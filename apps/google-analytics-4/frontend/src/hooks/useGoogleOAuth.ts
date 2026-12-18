import { useCallback, useEffect, useRef, useState } from 'react';
import type { Api } from 'apis/api';
import { OAUTH_COMPLETE_MESSAGE } from '../oauthCallback';

const POPUP_FEATURES = 'height=700,width=450';
const POPUP_POLL_MS = 500;
const STATUS_ATTEMPTS = 5;
const STATUS_DELAY_MS = 500;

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

interface CompleteMessage {
  type: typeof OAUTH_COMPLETE_MESSAGE;
  code: string;
  state: string;
}

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

function isCompleteMessage(data: unknown): data is CompleteMessage {
  if (typeof data !== 'object' || data === null) return false;
  const { type, code, state } = data as Record<string, unknown>;
  return type === OAUTH_COMPLETE_MESSAGE && isNonEmptyString(code) && isNonEmptyString(state);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function useGoogleOAuth({ api, notifier, enabled }: Options) {
  // undefined while the first status check is loading
  const [isConnected, setIsConnected] = useState<boolean | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);

  const apiRef = useRef(api);
  const notifierRef = useRef(notifier);
  apiRef.current = api;
  notifierRef.current = notifier;

  const isBusyRef = useRef(false);
  const mountedRef = useRef(true);
  const teardownRef = useRef<(() => void) | null>(null);

  const updateBusy = useCallback((busy: boolean) => {
    isBusyRef.current = busy;
    if (mountedRef.current) setIsBusy(busy);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      teardownRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      setIsConnected(undefined);
      return;
    }
    let cancelled = false;
    apiRef.current
      .checkOauthStatus()
      .then((status) => !cancelled && setIsConnected(status.connected))
      .catch(() => !cancelled && setIsConnected(false));
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const confirmConnected = useCallback(async () => {
    for (let attempt = 0; attempt < STATUS_ATTEMPTS; attempt++) {
      if (attempt > 0) await sleep(STATUS_DELAY_MS * attempt);
      try {
        if ((await apiRef.current.checkOauthStatus()).connected) return true;
      } catch {
        // try again
      }
    }
    return false;
  }, []);

  const completeConnection = useCallback(
    async (code: string, state: string) => {
      try {
        await apiRef.current.completeOauth(code, state);
        const connected = await confirmConnected();
        if (!mountedRef.current) return;
        if (connected) {
          setIsConnected(true);
          notifierRef.current.success('Connected to Google.');
        } else {
          notifierRef.current.error('Could not confirm the Google connection. Please try again.');
        }
      } catch {
        if (mountedRef.current) {
          notifierRef.current.error('Could not complete the Google connection. Please try again.');
        }
      } finally {
        updateBusy(false);
      }
    },
    [confirmConnected, updateBusy]
  );

  const connect = useCallback(async () => {
    if (isBusyRef.current) return;
    teardownRef.current?.();
    updateBusy(true);

    try {
      const { authorizeUrl } = await apiRef.current.initiateOauth();
      const popup = window.open(authorizeUrl, '_blank', POPUP_FEATURES);
      if (!popup) {
        notifierRef.current.error(
          'The Google sign-in window was blocked. Allow pop-ups and retry.'
        );
        updateBusy(false);
        return;
      }

      let completing = false;

      const teardown = () => {
        window.removeEventListener('message', onMessage);
        window.clearInterval(poll);
        if (!popup.closed) popup.close();
        teardownRef.current = null;
      };

      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin || event.source !== popup) return;
        if (!isCompleteMessage(event.data) || completing) return;
        completing = true;
        teardown();
        void completeConnection(event.data.code, event.data.state);
      };

      // closing the popup without a message (for example denying consent) ends the attempt
      const poll = window.setInterval(() => {
        if (popup.closed && !completing) {
          teardown();
          updateBusy(false);
        }
      }, POPUP_POLL_MS);

      window.addEventListener('message', onMessage);
      teardownRef.current = teardown;
    } catch {
      notifierRef.current.error('Could not start the Google sign-in. Please try again.');
      updateBusy(false);
    }
  }, [completeConnection, updateBusy]);

  const disconnect = useCallback(async () => {
    if (isBusyRef.current) return;
    updateBusy(true);
    try {
      await apiRef.current.disconnectOauth();
      if (mountedRef.current) setIsConnected(false);
      notifierRef.current.success('Disconnected from Google.');
    } catch {
      notifierRef.current.error('Could not disconnect from Google. Please try again.');
    } finally {
      updateBusy(false);
    }
  }, [updateBusy]);

  return { isConnected, isBusy, connect, disconnect };
}
