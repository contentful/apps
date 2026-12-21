/**
 * Origins for the Google OAuth popup.
 *
 * Google redirects to a callback page on a stable `ctfapps.net` host (the redirect URI). The app
 * itself runs in an iframe on a different origin, so the callback page posts the result across
 * origins. Both sides use exact origins, never `*`.
 */

/** Production callback host. Redirect URI: `https://google-analytics-4-v2.ctfapps.net/index.html`. */
export const PROD_CALLBACK_ORIGIN = 'https://google-analytics-4-v2.ctfapps.net';
/** Dev and test callback host. Redirect URI: `https://google-analytics-4-v2-dev.ctfapps.net/index.html`. */
export const DEV_CALLBACK_ORIGIN = 'https://google-analytics-4-v2-dev.ctfapps.net';

/** Origins the app accepts the popup's message from. */
export const OAUTH_CALLBACK_ORIGINS: readonly string[] = [
  PROD_CALLBACK_ORIGIN,
  DEV_CALLBACK_ORIGIN,
];

/**
 * App iframe origins each callback host may post the result to.
 * A hosted bundle is served from `https://<App Definition ID as a UUID>.ctfcloud.net`.
 */
const APP_ORIGINS_BY_CALLBACK_ORIGIN: Readonly<Record<string, readonly string[]>> = {
  [PROD_CALLBACK_ORIGIN]: [
    // 5DlxOS0KvGS1Wk362xgvbN (production)
    'https://b922ef2b-607e-4411-9386-597b9fac89a7.ctfcloud.net',
  ],
  [DEV_CALLBACK_ORIGIN]: [
    // 42yub8HtSmIclUlVBHpHHP (test)
    'https://84c837a7-6d31-403f-a636-f0a8d5b68651.ctfcloud.net',
    // 5eHTUt9pILTGjYk3VFE9ta (development): App URL served by `npm start`
    'http://localhost:3000',
  ],
};

/** The app origins a callback page on `callbackOrigin` may post to; empty for any other host. */
export function appOriginsFor(callbackOrigin: string): readonly string[] {
  return Object.prototype.hasOwnProperty.call(APP_ORIGINS_BY_CALLBACK_ORIGIN, callbackOrigin)
    ? APP_ORIGINS_BY_CALLBACK_ORIGIN[callbackOrigin]
    : [];
}

export function isTrustedCallbackOrigin(origin: string): boolean {
  return OAUTH_CALLBACK_ORIGINS.includes(origin);
}
