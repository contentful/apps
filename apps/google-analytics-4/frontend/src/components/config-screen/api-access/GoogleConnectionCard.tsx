import { Badge, Button, Card, Flex, Note, Paragraph, Spinner } from '@contentful/f36-components';
import type { OAuthStatus } from '../../../hooks/useGoogleOAuth';

interface Props {
  isAppInstalled: boolean;
  status: OAuthStatus;
  isBusy: boolean;
  // the app was configured with a service account before OAuth existed
  hasLegacyServiceAccount: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onRetry: () => void;
}

const GoogleConnectionCard = (props: Props) => {
  const {
    isAppInstalled,
    status,
    isBusy,
    hasLegacyServiceAccount,
    onConnect,
    onDisconnect,
    onRetry,
  } = props;

  if (!isAppInstalled) {
    return (
      <Card>
        <Paragraph marginBottom="none">Save to install the app, then connect to Google.</Paragraph>
      </Card>
    );
  }

  // the connection is unknown, so Connect must not be offered
  if (status === 'error') {
    return (
      <Card>
        <Flex flexDirection="column" alignItems="flex-start" gap="spacingS">
          <Note variant="negative">Could not check your Google connection.</Note>
          <Button variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        </Flex>
      </Card>
    );
  }

  if (status === 'loading') {
    return (
      <Card>
        <Flex alignItems="center" gap="spacingXs">
          <Spinner />
          <Paragraph marginBottom="none">Checking your Google connection…</Paragraph>
        </Flex>
      </Card>
    );
  }

  return (
    <Card>
      <Flex flexDirection="column" alignItems="flex-start" gap="spacingS">
        {status === 'connected' ? (
          <>
            <Badge variant="positive">Connected to Google</Badge>
            <Paragraph marginBottom="none">
              Everyone using this app reads Google Analytics data through this connection.
            </Paragraph>
            <Button
              variant="secondary"
              onClick={onDisconnect}
              isDisabled={isBusy}
              isLoading={isBusy}>
              Disconnect
            </Button>
          </>
        ) : (
          <>
            <Badge variant="negative">Not connected</Badge>
            {hasLegacyServiceAccount && (
              <Note variant="warning">
                This app used a service account key before. Connect with Google to keep showing
                Google Analytics data.
              </Note>
            )}
            <Paragraph marginBottom="none">
              Connect a Google account with read access to your Google Analytics 4 properties.
            </Paragraph>
            <Button variant="primary" onClick={onConnect} isDisabled={isBusy} isLoading={isBusy}>
              Connect with Google
            </Button>
          </>
        )}
      </Flex>
    </Card>
  );
};

export default GoogleConnectionCard;
