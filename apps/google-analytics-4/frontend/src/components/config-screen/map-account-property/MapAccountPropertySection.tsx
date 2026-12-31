import { useMemo } from 'react';
import { Stack, Box, Subheading, Paragraph, Skeleton, Flex } from '@contentful/f36-components';
import { AccountSummaries } from 'apis/apiTypes';
import { KeyValueMap } from '@contentful/app-sdk/dist/types/entities';
import Note from 'components/common/Note/Note';
import { AccountsState } from 'components/config-screen/api-access/ApiAccessSection';
import MapAccountPropertyDropdown from 'components/config-screen/map-account-property/MapAccountPropertyDropdown';

interface Props {
  accounts: AccountsState;
  parameters: KeyValueMap;
  mergeSdkParameters: (parameters: KeyValueMap) => void;
  originalPropertyId: string;
}

const byDisplayName = (a: { displayName: string }, b: { displayName: string }) =>
  a.displayName.localeCompare(b.displayName);

const sortAccountSummaries = (accounts: AccountSummaries): AccountSummaries =>
  accounts
    .map((account) => ({
      ...account,
      propertySummaries: [...account.propertySummaries].sort(byDisplayName),
    }))
    .sort(byDisplayName);

export default function MapAccountPropertySection(props: Props) {
  const { accounts, parameters, mergeSdkParameters, originalPropertyId } = props;

  const selectedPropertyId: string = parameters.propertyId ?? '';
  const readyAccounts = accounts.status === 'ready' ? accounts.accounts : undefined;

  const sortedAccountSummaries = useMemo(
    () => sortAccountSummaries(readyAccounts ?? []),
    [readyAccounts]
  );

  // Only the saved property can be "deleted"; a freshly picked one always comes from the options
  const isPropertyIdInOptions =
    selectedPropertyId !== originalPropertyId ||
    sortedAccountSummaries.some((accountSummary) =>
      accountSummary.propertySummaries.some(
        (propertySummary) => propertySummary.property === originalPropertyId
      )
    );

  const handleSelectionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    mergeSdkParameters({ propertyId: e.target.value });
  };

  const renderBody = () => {
    switch (accounts.status) {
      case 'loading':
        return (
          <Flex marginTop="none" fullWidth={true}>
            <Skeleton.Container svgHeight={139}>
              <Skeleton.BodyText numberOfLines={6} />
            </Skeleton.Container>
          </Flex>
        );
      case 'disconnected':
      case 'error':
        // The account list was not read, so nothing can be said about the saved property
        return (
          <Note body="Connect Google above to see the available properties." variant="warning" />
        );
      case 'ready':
        return (
          <Box marginTop="none">
            <MapAccountPropertyDropdown
              onSelectionChange={handleSelectionChange}
              isPropertyIdInOptions={isPropertyIdInOptions}
              selectedPropertyId={selectedPropertyId}
              sortedAccountSummaries={sortedAccountSummaries}
              originalPropertyId={originalPropertyId}
            />
          </Box>
        );
    }
  };

  return (
    <Stack spacing="spacingL" flexDirection="column" alignItems="flex-start">
      <div>
        <Subheading marginBottom="spacingXs">Google Analytics 4 property</Subheading>
        <Paragraph marginBottom="none">
          In the dropdown below, select the Google Analytics 4 property that's connected to the
          website where your content appears.
        </Paragraph>
      </div>
      {renderBody()}
    </Stack>
  );
}
