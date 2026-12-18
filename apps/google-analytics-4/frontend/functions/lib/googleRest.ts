import { ERROR_TYPE_MAP, FunctionError } from './errors';
import { requireOauthSdk } from './oauth';

export type JsonRecord = Record<string, unknown>;

export const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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
        ERROR_TYPE_MAP.invalidProperty,
        400
      );
    case 403:
      return new FunctionError(
        'The connected Google account cannot access this property.',
        ERROR_TYPE_MAP.propertyAccessDenied,
        403
      );
    default:
      return new FunctionError(
        message ?? `Google returned an error (${status}).`,
        ERROR_TYPE_MAP.unknown,
        status
      );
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

  const text = await response.text().catch(() => '');
  let parsed: unknown;
  let parseFailed = false;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parseFailed = true;
    }
  }

  if (!response.ok) throw mapGoogleError(response.status, parsed);
  if (parseFailed) {
    throw new FunctionError('Google returned invalid JSON.', ERROR_TYPE_MAP.invalidJson, 502);
  }
  if (!isRecord(parsed)) {
    throw new FunctionError(
      'Google returned an unexpected response.',
      ERROR_TYPE_MAP.malformedApiResponse,
      502
    );
  }
  return parsed;
}
