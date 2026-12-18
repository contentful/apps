import { ERROR_TYPE_MAP, FunctionError } from './errors';

export interface OAuthSDK {
  init(): Promise<{ authorizeUrl: string }>;
  exchange(params: { code: string; state: string }): Promise<unknown>;
  token(): Promise<{ accessToken: string }>;
  revoke(): Promise<unknown>;
}

const OAUTH_METHODS = ['init', 'exchange', 'token', 'revoke'] as const;

function isOAuthSdk(value: unknown): value is OAuthSDK {
  if (typeof value !== 'object' || value === null) return false;
  return OAUTH_METHODS.every(
    (method) => typeof (value as Record<string, unknown>)[method] === 'function'
  );
}

/** `oauthSdk` is injected by the platform but is not part of the toolkit types. */
export function getOauthSdk(context: unknown): OAuthSDK | null {
  if (typeof context !== 'object' || context === null || !('oauthSdk' in context)) return null;
  const sdk = (context as { oauthSdk: unknown }).oauthSdk;
  return isOAuthSdk(sdk) ? sdk : null;
}

export function requireOauthSdk(context: unknown): OAuthSDK {
  const sdk = getOauthSdk(context);
  if (!sdk) {
    throw new FunctionError(
      'OAuth is not available in this context.',
      ERROR_TYPE_MAP.unexpected,
      500
    );
  }
  return sdk;
}
