import { ERROR_TYPE_MAP, FunctionError, malformedResponse } from './errors';
import { isRecord, type JsonRecord } from './json';
import { requireOauthSdk } from './oauth';

export async function getAccessToken(context: unknown): Promise<string> {
  const sdk = requireOauthSdk(context);
  try {
    const { accessToken } = await sdk.token();
    if (typeof accessToken === 'string' && accessToken.length > 0) return accessToken;
  } catch {
    // fall through: any token failure means there is no usable connection
  }
  throw new FunctionError(
    'Google account is not connected. A Space Admin needs to reconnect it.',
    ERROR_TYPE_MAP.notConnected,
    401
  );
}

function googleMessage(body: unknown): string | undefined {
  if (!isRecord(body) || !isRecord(body.error)) return undefined;
  const message = body.error.message;
  return typeof message === 'string' ? message.slice(0, 300) : undefined;
}

const API_DISABLED_REASON = /SERVICE_DISABLED|accessNotConfigured/i;
const QUOTA_REASON = /rate.?limit|dailyLimit|quota|RESOURCE_EXHAUSTED/i;

type ForbiddenKind = 'apiDisabled' | 'quota' | 'accessDenied' | 'other';

// 403 is also used for a disabled API and for quota/rate limits; only the rest are access problems.
function classifyForbidden(body: unknown): ForbiddenKind {
  if (!isRecord(body) || !isRecord(body.error)) return 'accessDenied';
  const { status, errors, details } = body.error;
  const reasons = [errors, details]
    .filter(Array.isArray)
    .flat()
    .map((item) => (isRecord(item) ? item.reason : undefined))
    .filter((reason): reason is string => typeof reason === 'string');
  if (reasons.some((reason) => API_DISABLED_REASON.test(reason))) return 'apiDisabled';
  if (status === 'RESOURCE_EXHAUSTED' || reasons.some((reason) => QUOTA_REASON.test(reason))) {
    return 'quota';
  }
  if (typeof status === 'string' && status !== 'PERMISSION_DENIED') return 'other';
  return 'accessDenied';
}

const apiDisabled = (message?: string) =>
  new FunctionError(
    'A Google Analytics API is not enabled for this connection.',
    ERROR_TYPE_MAP.apiDisabled,
    403,
    message ?? null
  );

const quotaExceeded = (message?: string) =>
  new FunctionError(
    'Google Analytics request limits were reached. Try again later.',
    ERROR_TYPE_MAP.quotaExceeded,
    429,
    message ?? null
  );

function mapGoogleError(status: number, body: unknown): FunctionError {
  const message = googleMessage(body);
  switch (status) {
    case 401:
      return new FunctionError(
        'Google rejected the connection. A Space Admin needs to reconnect it.',
        ERROR_TYPE_MAP.notConnected,
        401
      );
    case 400:
      return new FunctionError(
        message ?? 'Google rejected the request.',
        ERROR_TYPE_MAP.rejectedRequest,
        400
      );
    case 429:
      return quotaExceeded(message);
    case 403: {
      const kind = classifyForbidden(body);
      if (kind === 'apiDisabled') return apiDisabled(message);
      if (kind === 'quota') return quotaExceeded(message);
      if (kind === 'accessDenied') {
        return new FunctionError(
          'The connected Google account cannot access this property.',
          ERROR_TYPE_MAP.propertyAccessDenied,
          403
        );
      }
      break;
    }
  }
  return new FunctionError(
    message ?? `Google returned an error (${status}).`,
    ERROR_TYPE_MAP.unknown,
    status
  );
}

function tryParseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/**
 * Calls a Google REST API with the access token. Never logs headers or bodies and never retries
 * (`oauthSdk.token()` refreshes expired tokens).
 */
export async function googleFetch(
  url: string,
  init: { method: 'GET' | 'POST'; body?: unknown },
  token: string
): Promise<JsonRecord> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new FunctionError('Could not reach Google.', ERROR_TYPE_MAP.failedFetch, 502);
  }

  // An unreadable body only matters for successful responses; errors still map by HTTP status
  let text = '';
  try {
    text = await response.text();
  } catch {
    if (response.ok) {
      throw new FunctionError('Could not reach Google.', ERROR_TYPE_MAP.failedFetch, 502);
    }
  }

  const parsed = text ? tryParseJson(text) : ({ ok: true, value: undefined } as const);
  if (!response.ok) throw mapGoogleError(response.status, parsed.ok ? parsed.value : undefined);
  if (!parsed.ok) {
    throw new FunctionError('Google returned invalid JSON.', ERROR_TYPE_MAP.invalidJson, 502);
  }
  if (!isRecord(parsed.value)) throw malformedResponse();
  return parsed.value;
}
