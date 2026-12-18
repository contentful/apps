import { useEffect } from 'react';
import { useState } from 'react';
import { Subheading, Paragraph, Stack, Note } from '@contentful/f36-components';
import { KeyValueMap } from '@contentful/app-sdk/dist/types/entities';
import { useSDK } from '@contentful/react-apps-toolkit';
import GoogleConnectionCard from 'components/config-screen/api-access/GoogleConnectionCard';
import { useApi } from 'hooks/useApi';
import { useGoogleOAuth } from 'hooks/useGoogleOAuth';
import { AccountSummaries } from 'apis/apiTypes';

interface Props {
  onAccountSummariesChange: (accountSummaries: AccountSummaries) => void;
  isAppInstalled: boolean;
  parameters: KeyValueMap;
  // true while the app is not connected or the account has nothing to report on
  onHasServiceCheckErrorsChange: (hasErrors: boolean) => void;
  onIsApiAccessLoading: (isLoading: boolean) => void;
}

const ApiAccessSection = (props: Props) => {
  const {
    onAccountSummariesChange,
    isAppInstalled,
    parameters,
    onHasServiceCheckErrorsChange,
    onIsApiAccessLoading,
  } = props;

  const sdk = useSDK();
  const api = useApi();
  const { isConnected, isBusy, connect, disconnect } = useGoogleOAuth({
    api,
    notifier: sdk.notifier,
    enabled: isAppInstalled,
  });
  const [loadError, setLoadError] = useState<string>();

  useEffect(() => {
    if (isConnected === undefined) return;

    if (!isConnected) {
      setLoadError(undefined);
      onAccountSummariesChange([]);
      onHasServiceCheckErrorsChange(true);
      onIsApiAccessLoading(false);
      return;
    }

    let cancelled = false;
    onIsApiAccessLoading(true);
    api
      .listAccountSummaries()
      .then((accountSummaries) => {
        if (cancelled) return;
        setLoadError(undefined);
        onAccountSummariesChange(accountSummaries);
        onHasServiceCheckErrorsChange(accountSummaries.length === 0);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setLoadError(
          e instanceof Error ? e.message : 'Google Analytics accounts could not be loaded.'
        );
        onAccountSummariesChange([]);
        onHasServiceCheckErrorsChange(true);
      })
      .finally(() => {
        if (!cancelled) onIsApiAccessLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // The callbacks are recreated by the parent on every render; depending on them would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, isConnected]);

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
        isConnected={isConnected}
        isBusy={isBusy}
        hasLegacyServiceAccount={Boolean(parameters?.serviceAccountKeyId)}
        onConnect={connect}
        onDisconnect={disconnect}
      />
      {loadError && <Note variant="negative">{loadError}</Note>}
    </Stack>
  );
};

export default ApiAccessSection;
