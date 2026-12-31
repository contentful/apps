import { Stack, Select, TextLink, Paragraph } from '@contentful/f36-components';
import { ExternalLinkIcon } from '@contentful/f36-icons';
import { ConfigurationWarningTypes } from 'types';
import { AccountSummaries } from 'apis/apiTypes';
import { styles } from 'components/config-screen/map-account-property/MapAccountPropertyDropdown.styles';
import {
  NO_PROPERTIES,
  getPropertyDeletedMsg,
  WarningTypes,
} from 'components/config-screen/WarningDisplay/constants/warningMessages';
import WarningDisplay from 'components/config-screen/WarningDisplay/WarningDisplay';
import Note from 'components/common/Note/Note';

interface Props {
  onSelectionChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  isPropertyIdInOptions: boolean;
  selectedPropertyId: string;
  sortedAccountSummaries: AccountSummaries;
  originalPropertyId: string;
}

// "properties/123" -> "123"
const getIdOnly = (unformattedId: string) => unformattedId.split('/').pop() ?? unformattedId;

const MapAccountPropertyDropdown = (props: Props) => {
  const {
    onSelectionChange,
    isPropertyIdInOptions,
    selectedPropertyId,
    sortedAccountSummaries,
    originalPropertyId,
  } = props;

  // Nothing saved yet means nothing can have been deleted
  const isDeleted =
    Boolean(originalPropertyId) &&
    selectedPropertyId === originalPropertyId &&
    !isPropertyIdInOptions;
  const warningType: ConfigurationWarningTypes = isDeleted
    ? WarningTypes.Error
    : WarningTypes.Empty;
  const tooltipContent = isDeleted ? getPropertyDeletedMsg(getIdOnly(originalPropertyId)) : '';
  const selectionValue = isDeleted ? '' : selectedPropertyId;

  return (
    <>
      {sortedAccountSummaries.length ? (
        <Stack spacing="spacingXs" flexDirection="column" alignItems="flex-start">
          <Stack spacing="spacingXs">
            <WarningDisplay warningType={warningType} tooltipContent={tooltipContent} />
            <Select
              testId="accountPropertyDropdown"
              value={selectionValue}
              onChange={onSelectionChange}
              isInvalid={isDeleted}>
              <Select.Option key="empty option" value="" isDisabled>
                Select a property...
              </Select.Option>
              {sortedAccountSummaries.map((accountSummary) => (
                <optgroup
                  label={`${accountSummary.displayName} (${getIdOnly(accountSummary.account)})`}
                  key={accountSummary.account}>
                  {accountSummary.propertySummaries.map((propertySummary) => (
                    <Select.Option key={propertySummary.property} value={propertySummary.property}>
                      {`${propertySummary.displayName} (${getIdOnly(propertySummary.property)})`}
                    </Select.Option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Stack>
          <Paragraph marginTop="spacingM" className={styles.helpText}>
            If you don't see a property in the dropdown, make sure the Google account connected
            above has "viewer" access to it in Google Analytics. <em>Note:</em> Only Google
            Analytics 4 properties are listed; Google "Universal Analytics" properties are not
            supported. See{' '}
            <TextLink
              href="https://support.google.com/analytics/answer/10759417"
              target="_blank"
              icon={<ExternalLinkIcon />}
              alignIcon="end">
              "Make the switch to Google Analytics 4"
            </TextLink>{' '}
            for more information.
          </Paragraph>
        </Stack>
      ) : (
        <Note body={NO_PROPERTIES} variant="warning" />
      )}
    </>
  );
};

export default MapAccountPropertyDropdown;
