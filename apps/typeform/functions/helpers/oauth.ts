import type { FunctionEventContext } from '@contentful/node-apps-toolkit';

export type OAuthSDK = {
  init: () => Promise<{ authorizeUrl: string }>;
  exchange: (payload: { code: string; state: string }) => Promise<{ success: boolean }>;
  token: () => Promise<{ tokenType: string; accessToken: string; expiry: number }>;
  revoke: () => Promise<void>;
};

type OAuthContext = FunctionEventContext & { oauthSdk?: OAuthSDK };

export const getOAuthSdk = (context: FunctionEventContext): OAuthSDK => {
  const { oauthSdk } = context as OAuthContext;

  if (!oauthSdk) {
    throw new Error('No OAuth SDK available in context');
  }

  return oauthSdk;
};
