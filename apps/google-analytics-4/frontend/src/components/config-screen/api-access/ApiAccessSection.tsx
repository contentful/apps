import { useEffect } from 'react';
import { useState } from 'react';
import { Subheading, Paragraph, Stack, Note } from '@contentful/f36-components';
import { KeyValueMap } from '@contentful/app-sdk/dist/types/entities';
import { useSDK } from '@contentful/react-apps-toolkit';
import GoogleConnectionCard from 'components/config-screen/api-access/GoogleConnectionCard';
import { useApi } from 'hooks/useApi';
import { useGoogleOAuth } from 'hooks/useGoogleOAuth';
import { AccountSummaries } from 'apis/apiTypes';

/** What is known about the Google Analytics accounts the connected Google user can read. */
export type AccountsState =
  | { status: 'loading' }
  | { status: 'disconnected' }
  | { status: 'error' }
  | { status: 'ready'; accounts: AccountSummaries };

interface Props {
  onAccountsChange: (state: AccountsState) => void;
  isAppInstalled: boolean;
  parameters: KeyValueMap;
}

const DISCONNECT_CONFIRMATION = {
  title: 'Disconnect Google?',
  message:
    'The Google Analytics sidebar stops showing data in every space entry until a Space Admin connects Google again.',
  intent: 'negative',
  confirmLabel: 'Disconnect',
  cancelLabel: 'Keep connected',
} as const;

const ApiAccessSection = (props: Props) => {
  const { onAccountsChange, isAppInstalled, parameters } = props;

  const sdk = useSDK();
  const api = useApi();
  const { status, isBusy, retry, connect, disconnect } = useGoogleOAuth({
    api,
    notifier: sdk.notifier,
    enabled: isAppInstalled,
  });
  const confirmAndDisconnect = async () => {
    const confirmed = await sdk.dialogs.openConfirm(DISCONNECT_CONFIRMATION);
    if (confirmed) await disconnect();
  };
  const [loadError, setLoadError] = useState<string>();

  useEffect(() => {
    if (status === 'loading' || status === 'error') return;

    if (status === 'disconnected') {
      setLoadError(undefined);
      onAccountsChange({ status: 'disconnected' });
      return;
    }

    let cancelled = false;
    onAccountsChange({ status: 'loading' });
    api
      .listAccountSummaries()
      .then((accounts) => {
        if (cancelled) return;
        setLoadError(undefined);
        onAccountsChange({ status: 'ready', accounts });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setLoadError(
          e instanceof Error ? e.message : 'Google Analytics accounts could not be loaded.'
        );
        onAccountsChange({ status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [api, status, onAccountsChange]);

  return (
    <Stack spacing="spacingL" flexDirection="column" alignItems="flex-start">
      <div>
        <Subheading marginBottom="spacingXs">API access</Subheading>
        <Paragraph marginBottom="none">
          Connect your Google account to let this application read Google Analytics 4 data
        </Paragraph>
      </div>
      <GoogleConnectionCard
        isAppInstalled={isAppInstalled}
        status={status}
        isBusy={isBusy}
        onRetry={retry}
        hasLegacyServiceAccount={Boolean(parameters?.serviceAccountKeyId)}
        onConnect={connect}
        onDisconnect={confirmAndDisconnect}
      />
      {loadError && <Note variant="negative">{loadError}</Note>}
    </Stack>
  );
};

export default ApiAccessSection;
