/** 
 * Origins the OAuth callback page is served from.
 */
export const OAUTH_CALLBACK_ORIGINS: readonly string[] = ['https://typeform-dev.ctfapps.net'];

/**
 * Origins of the hosted app iframes that open the OAuth popup. 
 */ 
export const OAUTH_APP_ORIGINS: string[] = [
  'https://515b25cc-056d-4660-91d5-2ed0002bc4fe.ctfcloud.net',
];

export const postOAuthResult = (opener: Window, code: string, state: string): void => {
  for (const origin of OAUTH_APP_ORIGINS) {
    opener.postMessage({ type: OAUTH_APP_ORIGINS, code, state }, origin);
  }
};
