export const OAUTH_COMPLETE_MESSAGE = 'oauth:complete';

/**
 * The Google consent popup redirects back to this app's URL with `?code&state` (or `?error`).
 * This must run before Sentry or Segment initialize so the code never reaches either of them.
 * Returns true when the page is an OAuth callback and the normal app must not boot.
 */
export function handleOAuthCallback(win: Window = window): boolean {
  const opener: Window | null = win.opener;
  const params = new URLSearchParams(win.location.search);
  if (!opener || !(params.has('code') || params.has('error'))) return false;

  const code = params.get('code');
  const state = params.get('state');
  if (code && state) {
    opener.postMessage({ type: OAUTH_COMPLETE_MESSAGE, code, state }, win.location.origin);
  }
  win.close();
  return true;
}
