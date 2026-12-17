import { useCallback, useEffect, useRef, useState } from 'react';
import { BaseAppSDK } from '@contentful/app-sdk';
import { OAUTH_CALLBACK_ORIGINS, OAUTH_COMPLETE } from '../utils/oauthOrigins';

type OAuthSDK = Pick<BaseAppSDK, 'cma' | 'ids' | 'notifier'>;

export function useTypeformOAuth(sdk: OAuthSDK) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const popupRef = useRef<Window | null>(null);
  const messageHandlerRef = useRef<((event: MessageEvent) => void) | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      const actionCall = await sdk.cma.appActionCall.createWithResponse(
        {
          appDefinitionId: sdk.ids.app!,
          appActionId: 'checkStatusAction',
        },
        { parameters: {} }
      );

      const { body } = JSON.parse(actionCall.response.body);
      setConnected(body.connected === true);
    } catch (_error) {
      setConnected(false);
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

          setConnected(true);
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

      popupRef.current = window.open(
        authorizationUrl,
        'Typeform Contentful',
        'left=150,top=10,width=800,height=900'
      );
    } catch (e) {
      console.error('Failed to initiate the OAuth flow:', e);
      sdk.notifier.error('Failed to initiate the Typeform OAuth flow. Please try again.');
      cleanup();
    }
  };

  return { connected, setConnected, checkStatus, executeOauth };
}
