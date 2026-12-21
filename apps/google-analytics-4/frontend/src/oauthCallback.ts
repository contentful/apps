import { appOriginsFor } from './oauthOrigins';

export const OAUTH_COMPLETE_MESSAGE = 'oauth:complete';
export const OAUTH_ERROR_MESSAGE = 'oauth:error';

// Everything Google may append to the redirect. None of it may stay in the address bar.
const CALLBACK_PARAMS = [
  'code',
  'state',
  'error',
  'error_description',
  'scope',
  'authuser',
  'prompt',
];

function removeCallbackParams(win: Window) {
  const url = new URL(win.location.href);
  CALLBACK_PARAMS.forEach((name) => url.searchParams.delete(name));
  win.history.replaceState(win.history.state, '', url);
}

/**
 * The Google consent popup redirects to this bundle on the callback host (see `oauthOrigins.ts`)
 * with `?code&state` (or `?error`). This must run before Sentry or Segment initialize so the code
 * never reaches either of them.
 * Returns true when the page is an OAuth callback and the normal app must not boot.
 */
export function handleOAuthCallback(win: Window = window): boolean {
  const params = new URLSearchParams(win.location.search);
  if (!params.has('code') && !params.has('error')) return false;

  const opener: Window | null = win.opener;
  if (!opener) {
    // Not our popup (or the opener was lost): boot normally, but without the code in the URL.
    removeCallbackParams(win);
    return false;
  }

  const targetOrigins = appOriginsFor(win.location.origin);
  if (targetOrigins.length === 0) {
    // Not a known callback host: send the code nowhere. The app reports the closed popup.
    removeCallbackParams(win);
    win.close();
    return true;
  }

  const code = params.get('code');
  const state = params.get('state');
  const message =
    code && state
      ? { type: OAUTH_COMPLETE_MESSAGE, code, state }
      : { type: OAUTH_ERROR_MESSAGE, error: params.get('error') ?? 'invalid_response' };

  // The browser drops each message whose target origin is not the opener's origin.
  targetOrigins.forEach((origin) => opener.postMessage(message, origin));
  win.close();
  return true;
}
