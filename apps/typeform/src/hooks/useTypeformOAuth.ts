import { useCallback, useEffect, useRef, useState } from 'react';
import { BaseAppSDK } from '@contentful/app-sdk';
import { OAUTH_CALLBACK_ORIGINS, OAUTH_COMPLETE } from '../utils/oauthOrigins';

type OAuthSDK = Pick<BaseAppSDK, 'cma' | 'ids' | 'notifier'>;

export enum AuthState {
  Checking = 'checking',
  Connected = 'connected',
  Disconnected = 'disconnected',
}

const MAX_STATUS_ATTEMPTS = 5;
const STATUS_RETRY_DELAY_MS = 500;

export function useTypeformOAuth(sdk: OAuthSDK) {
  const [authState, setAuthState] = useState(AuthState.Checking);
  const popupRef = useRef<Window | null>(null);
  const messageHandlerRef = useRef<((event: MessageEvent) => void) | null>(null);

  // A failed call (e.g. a function cold start) doesn't mean the account is disconnected, so
  // retry before giving up. `authState` stays Checking until there is an answer.
  const checkStatus = useCallback(async () => {
    for (let attempt = 1; attempt <= MAX_STATUS_ATTEMPTS; attempt++) {
      try {
        const actionCall = await sdk.cma.appActionCall.createWithResponse(
          {
            appDefinitionId: sdk.ids.app!,
            appActionId: 'checkStatusAction',
          },
          { parameters: {} }
        );

        const { body } = JSON.parse(actionCall.response.body);
        setAuthState(body.connected === true ? AuthState.Connected : AuthState.Disconnected);
        return;
      } catch (error) {
        console.error(
          `Failed to check the Typeform connection status (attempt ${attempt}/${MAX_STATUS_ATTEMPTS}):`,
          error
        );

        if (attempt === MAX_STATUS_ATTEMPTS) {
          setAuthState(AuthState.Disconnected);
        } else {
          await new Promise((resolve) => setTimeout(resolve, STATUS_RETRY_DELAY_MS * attempt));
        }
      }
    }
  }, [sdk]);

  // Removes the message listener and closes the popup once the OAuth process is over
  const cleanup = useCallback(() => {
    if (messageHandlerRef.current) {
      window.removeEventListener('message', messageHandlerRef.current);
    }

    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.close();
    }
    popupRef.current = null;
  }, []);

  const handleOAuthMessage = useCallback(
    async ({ data, source, origin }: MessageEvent) => {
      if (source !== popupRef.current || !OAUTH_CALLBACK_ORIGINS.includes(origin)) {
        return;
      }

      const { type, code, state, error } = data;

      if (error) {
        console.error('There was an error authenticating. Please try again.');
        sdk.notifier.error('There was an error authenticating with Typeform. Please try again.');
        cleanup();
      } else if (type === OAUTH_COMPLETE) {
        try {
          const actionCall = await sdk.cma.appActionCall.createWithResponse(
            {
              appDefinitionId: sdk.ids.app!,
              appActionId: 'completeOauthAction',
            },
            { parameters: { code, state } }
          );

          const { status, body } = JSON.parse(actionCall.response.body);

          if (status !== 200) {
            throw new Error(body.message);
          }

          setAuthState(AuthState.Connected);
        } catch (e) {
          console.error('Failed to complete the OAuth flow:', e);
          sdk.notifier.error('There was an error authenticating with Typeform. Please try again.');
        } finally {
          cleanup();
        }
      }
    },
    [sdk, cleanup]
  );

  useEffect(() => {
    messageHandlerRef.current = (event: MessageEvent) => {
      void handleOAuthMessage(event);
    };
  }, [handleOAuthMessage]);

  // Don't leave the listener or the popup behind if the component goes away mid-flow
  useEffect(() => cleanup, [cleanup]);

  const executeOauth = async () => {
    if (messageHandlerRef.current) {
      window.removeEventListener('message', messageHandlerRef.current);
      window.addEventListener('message', messageHandlerRef.current);
    }

    try {
      const actionCall = await sdk.cma.appActionCall.createWithResponse(
        {
          appDefinitionId: sdk.ids.app!,
          appActionId: 'initiateOauthAction',
        },
        { parameters: {} }
      );

      const { authorizationUrl } = JSON.parse(actionCall.response.body).body;

      const popUp = window.open(
        authorizationUrl,
        'Typeform Contentful',
        'left=150,top=10,width=800,height=900'
      );

      if (!popUp) throw Error('Could not open window');
      else popupRef.current = popUp;
    } catch (e) {
      console.error('Failed to initiate the OAuth flow:', e);
      sdk.notifier.error('Failed to initiate the Typeform OAuth flow. Please try again.');
      cleanup();
    }
  };

  return { authState, setAuthState, checkStatus, executeOauth };
}
