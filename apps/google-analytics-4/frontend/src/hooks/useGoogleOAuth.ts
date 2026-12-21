import { useCallback, useEffect, useRef, useState } from 'react';
import type { Api } from 'apis/api';
import { OAUTH_COMPLETE_MESSAGE, OAUTH_ERROR_MESSAGE } from '../oauthCallback';
import { isTrustedCallbackOrigin } from '../oauthOrigins';

const POPUP_FEATURES = 'height=700,width=450';
const POPUP_POLL_MS = 500;
const STATUS_ATTEMPTS = 5;
const STATUS_DELAY_MS = 500;
const GOOGLE_AUTHORIZE_HOST = 'accounts.google.com';

type OAuthApi = Pick<
  Api,
  'initiateOauth' | 'completeOauth' | 'checkOauthStatus' | 'disconnectOauth'
>;

interface Notifier {
  error(message: string): unknown;
  success(message: string): unknown;
}

interface Options {
  api: OAuthApi;
  notifier: Notifier;
  // false until the app is installed: app actions do not exist before that
  enabled: boolean;
}

export type OAuthStatus = 'loading' | 'connected' | 'disconnected' | 'error';
type KnownStatus = Exclude<OAuthStatus, 'loading'>;

type CallbackMessage =
  | { type: typeof OAUTH_COMPLETE_MESSAGE; code: string; state: string }
  | { type: typeof OAUTH_ERROR_MESSAGE; error: string };

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

function parseCallbackMessage(data: unknown): CallbackMessage | null {
  if (typeof data !== 'object' || data === null) return null;
  const { type, code, state, error } = data as Record<string, unknown>;
  if (type === OAUTH_COMPLETE_MESSAGE && isNonEmptyString(code) && isNonEmptyString(state)) {
    return { type, code, state };
  }
  if (type === OAUTH_ERROR_MESSAGE) {
    return { type, error: typeof error === 'string' ? error : 'unknown' };
  }
  return null;
}

// The popup must only ever be sent to Google, whatever the app action returns.
function isGoogleAuthorizeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === GOOGLE_AUTHORIZE_HOST;
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function readStatus(api: OAuthApi): Promise<KnownStatus> {
  try {
    return (await api.checkOauthStatus()).connected ? 'connected' : 'disconnected';
  } catch {
    return 'error';
  }
}

/** Resolves true once the connection is visible, trying again because it can lag the exchange. */
async function waitForConnection(api: OAuthApi, attempts: number): Promise<boolean> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await sleep(STATUS_DELAY_MS * attempt);
    if ((await readStatus(api)) === 'connected') return true;
  }
  return false;
}

/**
 * Watches the sign-in popup and reports exactly one outcome: the callback page's message, or
 * the popup being closed first. Returns a function that stops watching and closes the popup,
 * which also runs when the page itself goes away mid sign-in.
 */
function watchPopup(
  popup: Window,
  handlers: { onMessage: (message: CallbackMessage) => void; onClosed: () => void }
): () => void {
  let closedSeen = false;

  const stop = () => {
    window.removeEventListener('message', onMessage);
    window.removeEventListener('pagehide', stop);
    window.clearInterval(poll);
    if (!popup.closed) popup.close();
  };

  const onMessage = (event: MessageEvent) => {
    if (event.source !== popup || !isTrustedCallbackOrigin(event.origin)) return;
    const message = parseCallbackMessage(event.data);
    if (!message) return;
    stop();
    handlers.onMessage(message);
  };

  // The callback page posts its message and closes at once, so a closed popup may be observed
  // before the message is dispatched: wait one more tick before giving up.
  const poll = window.setInterval(() => {
    if (!popup.closed) return;
    if (!closedSeen) {
      closedSeen = true;
      return;
    }
    stop();
    handlers.onClosed();
  }, POPUP_POLL_MS);

  window.addEventListener('message', onMessage);
  window.addEventListener('pagehide', stop);
  return stop;
}

const SIGN_IN_FAILED_MSG = 'Could not start the Google sign-in. Please try again.';

export function useGoogleOAuth({ api, notifier, enabled }: Options) {
  const [status, setStatus] = useState<OAuthStatus>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [isBusy, setIsBusy] = useState(false);

  const apiRef = useRef(api);
  const notifierRef = useRef(notifier);
  apiRef.current = api;
  notifierRef.current = notifier;

  const isBusyRef = useRef(false);
  const mountedRef = useRef(true);
  const stopWatchingRef = useRef<(() => void) | null>(null);

  const updateBusy = useCallback((busy: boolean) => {
    isBusyRef.current = busy;
    if (mountedRef.current) setIsBusy(busy);
  }, []);

  const updateStatus = useCallback((next: OAuthStatus) => {
    if (mountedRef.current) setStatus(next);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopWatchingRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      setStatus('loading');
      return;
    }
    let cancelled = false;
    readStatus(apiRef.current).then((result) => !cancelled && setStatus(result));
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadKey]);

  const retry = useCallback(() => {
    setStatus('loading');
    setReloadKey((key) => key + 1);
  }, []);

  const completeConnection = useCallback(
    async (code: string, state: string) => {
      // If the call fails it may still have run (for example a timeout): the real status decides.
      let requestFailed = false;
      try {
        await apiRef.current.completeOauth(code, state);
      } catch {
        requestFailed = true;
      }
      const connected = await waitForConnection(
        apiRef.current,
        requestFailed ? 1 : STATUS_ATTEMPTS
      );

      if (connected) {
        updateStatus('connected');
        if (mountedRef.current) notifierRef.current.success('Connected to Google.');
      } else if (mountedRef.current) {
        notifierRef.current.error(
          requestFailed
            ? 'Could not complete the Google connection. Please try again.'
            : 'Could not confirm the Google connection. Please try again.'
        );
      }
      updateBusy(false);
    },
    [updateBusy, updateStatus]
  );

  const connect = useCallback(async () => {
    if (isBusyRef.current) return;
    stopWatchingRef.current?.();
    // Open synchronously: after an await the click's user activation is gone and popups get blocked.
    const popup = window.open('about:blank', '_blank', POPUP_FEATURES);
    if (!popup) {
      notifierRef.current.error('The Google sign-in window was blocked. Allow pop-ups and retry.');
      return;
    }
    updateBusy(true);

    let authorizeUrl: string | undefined;
    try {
      ({ authorizeUrl } = await apiRef.current.initiateOauth());
    } catch {
      authorizeUrl = undefined;
    }
    if (!mountedRef.current) {
      popup.close();
      return;
    }
    if (!authorizeUrl || !isGoogleAuthorizeUrl(authorizeUrl)) {
      popup.close();
      notifierRef.current.error(SIGN_IN_FAILED_MSG);
      updateBusy(false);
      return;
    }
    popup.location.href = authorizeUrl;

    stopWatchingRef.current = watchPopup(popup, {
      onMessage: (message) => {
        stopWatchingRef.current = null;
        if (message.type === OAUTH_COMPLETE_MESSAGE) {
          void completeConnection(message.code, message.state);
          return;
        }
        notifierRef.current.error(
          message.error === 'access_denied'
            ? 'Google access was not granted. Connect again and allow access to continue.'
            : 'Google could not sign you in. Please try again.'
        );
        updateBusy(false);
      },
      onClosed: () => {
        stopWatchingRef.current = null;
        notifierRef.current.error('The Google sign-in window was closed before it finished.');
        updateBusy(false);
      },
    });
  }, [completeConnection, updateBusy]);

  const disconnect = useCallback(async () => {
    if (isBusyRef.current) return;
    updateBusy(true);
    let outcome: KnownStatus = 'disconnected';
    try {
      await apiRef.current.disconnectOauth();
    } catch {
      // The call may still have run (for example a timeout): the real status decides.
      outcome = await readStatus(apiRef.current);
    }
    updateStatus(outcome);
    if (mountedRef.current) {
      if (outcome === 'disconnected') notifierRef.current.success('Disconnected from Google.');
      else notifierRef.current.error('Could not disconnect from Google. Please try again.');
    }
    updateBusy(false);
  }, [updateBusy, updateStatus]);

  return { status, isBusy, connect, disconnect, retry };
}
