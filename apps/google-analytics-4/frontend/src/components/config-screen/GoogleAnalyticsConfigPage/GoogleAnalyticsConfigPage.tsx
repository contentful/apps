import { useCallback, useEffect, useState } from 'react';
import { AppExtensionSDK, AppState, EditorInterface } from '@contentful/app-sdk';
import { useSDK } from '@contentful/react-apps-toolkit';
import GoogleAnalyticsIcon from 'components/common/GoogleAnalyticsIcon';
import { styles } from 'components/config-screen/GoogleAnalyticsConfigPage/GoogleAnalyticsConfigPage.styles';
import Splitter from 'components/common/Splitter';
import ApiAccessSection from 'components/config-screen/api-access/ApiAccessSection';
import AboutSection from 'components/config-screen/header/AboutSection';
import { AccountSummariesType } from 'types';
import { Box } from '@contentful/f36-components';
import AssignContentTypeSection from 'components/config-screen/assign-content-type/AssignContentTypeSection';
import MapAccountPropertySection from 'components/config-screen/map-account-property/MapAccountPropertySection';
import { KeyValueMap } from '@contentful/app-sdk/dist/types/entities';
import { generateEditorInterfaceAssignments } from 'helpers/contentTypeHelpers/contentTypeHelpers';
import HyperLink from 'components/common/HyperLink/HyperLink';
import { ExternalLinkIcon } from '@contentful/f36-icons';
import {
  getUniqueContentTypeIds,
  normalizeContentTypeRules,
} from 'helpers/contentTypeRules/contentTypeRules';

export default function GoogleAnalyticsConfigPage() {
  const [accountsSummaries, setAccountsSummaries] = useState<AccountSummariesType[]>([]);
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(false);
  const [parameters, setParameters] = useState<KeyValueMap>({});
  const [isValidAccountProperty, setIsValidAccountProperty] = useState<boolean>(true);
  const [isValidContentTypeAssignment, setIsValidContentTypeAssignment] = useState<boolean>(true);
  const [currentEditorInterface, setCurrentEditorInterface] = useState<Partial<EditorInterface>>(
    {} as Partial<EditorInterface>
  );
  const [originalParameters, setOriginalParameters] = useState<KeyValueMap>({});
  const [hasServiceCheckErrors, setHasServiceCheckErrors] = useState<boolean>(true);
  const [isSavingConfiguration, setIsSavingConfiguration] = useState<boolean>(false);
  const [showContentTypeValidation, setShowContentTypeValidation] = useState<boolean>(false);
  const [isApiAccessLoading, setIsApiAccessLoading] = useState(true);

  const sdk = useSDK<AppExtensionSDK>();

  const handleHasServiceCheckErrorsChange = (hasErrors: boolean) => {
    setHasServiceCheckErrors(hasErrors);
  };

  /** SDK Parameters handlers/effects **/
  const mergeSdkParameters = (_parameters: KeyValueMap) => {
    setParameters({ ...parameters, ..._parameters });
  };

  useEffect(() => {
    const fetchParametersFromSdk = async () => {
      const _parameters = await sdk.app.getParameters();
      if (_parameters) {
        setParameters(_parameters);
        setOriginalParameters(_parameters);
      }
    };

    fetchParametersFromSdk();
  }, [sdk]);

  useEffect(() => {
    const fetchEditorInterfaceFromSdk = async () => {
      const _currentState: AppState | null = await sdk.app.getCurrentState();
      if (_currentState) {
        setCurrentEditorInterface(_currentState ? _currentState.EditorInterface : {});
      }
    };

    fetchEditorInterfaceFromSdk();
  }, [sdk]);

  const handleConfigure = useCallback(async () => {
    setIsSavingConfiguration(true);
    setShowContentTypeValidation(true);

    // Property checks go here
    if (!isValidAccountProperty && isAppInstalled) {
      sdk.notifier.error('A valid property selection is required');
      setIsSavingConfiguration(false);
      return false;
    }

    // Content types checks go here
    if (!isValidContentTypeAssignment && isAppInstalled) {
      sdk.notifier.error('Invalid content types assignment');
      setIsSavingConfiguration(false);
      return false;
    }

    let parametersToSave = parameters;

    if (parameters.contentTypeRules || parameters.contentTypes) {
      const nonEmptyContentTypeRules = normalizeContentTypeRules(
        parameters.contentTypeRules,
        parameters.contentTypes
      ).filter((rule) => rule.contentTypeId !== '');

      parametersToSave = { ...parameters, contentTypeRules: nonEmptyContentTypeRules };
      setParameters(parametersToSave);
    }

    // Assign the app to the sidebar for saved content types
    const contentTypeIds = getUniqueContentTypeIds(parametersToSave.contentTypeRules ?? []);
    const newEditorInterfaceAssignments = generateEditorInterfaceAssignments(
      currentEditorInterface,
      contentTypeIds,
      'sidebar',
      1
    );

    setCurrentEditorInterface(newEditorInterfaceAssignments);
    setOriginalParameters(parametersToSave);

    const newAppState: AppState = {
      EditorInterface: newEditorInterfaceAssignments,
    };

    return {
      parameters: parametersToSave,
      targetState: newAppState,
    };
  }, [
    isValidAccountProperty,
    isAppInstalled,
    isValidContentTypeAssignment,
    parameters,
    currentEditorInterface,
    sdk.notifier,
  ]);

  // part 1 of transaction
  useEffect(() => {
    sdk.app.onConfigure(() => handleConfigure());
  }, [sdk, handleConfigure]);

  /** App installation handlers/effects **/
  useEffect(() => {
    const getIsAppInstalled = async () => {
      const isInstalled = await sdk.app.isInstalled();

      setIsAppInstalled(isInstalled);

      sdk.app.setReady();
    };

    getIsAppInstalled();
  }, [sdk]);

  // part 2 of transaction
  useEffect(() => {
    sdk.app.onConfigurationCompleted(() => {
      setIsAppInstalled(true);
      setIsSavingConfiguration(false);
    });
  }, [sdk]);

  /** isValid handlers for each Configuration component **/
  const handleIsValidAccountProperty = (isValid: boolean) => {
    setIsValidAccountProperty(isValid);
  };

  const handleIsValidContentTypeAssignment = (isValid: boolean) => {
    setIsValidContentTypeAssignment(isValid);
  };

  /** Shared state between ApiAccessSection and MapAccountPropertySection **/
  const handleAccountSummariesChange = (_accountSummaries: any[]) => {
    setAccountsSummaries(_accountSummaries);
  };

  const handleIsApiAccessLoading = (_isLoadingAdminApi: boolean) => {
    setIsApiAccessLoading(_isLoadingAdminApi);
  };

  const showPropertyDropdownAndContentTypeSection = () => {
    return !hasServiceCheckErrors || parameters.propertyId;
  };

  return (
    <>
      <Box className={styles.background} />
      <Box className={styles.body}>
        <AboutSection />
        <Splitter />
        <ApiAccessSection
          isAppInstalled={isAppInstalled}
          parameters={parameters}
          onAccountSummariesChange={handleAccountSummariesChange}
          onHasServiceCheckErrorsChange={handleHasServiceCheckErrorsChange}
          onIsApiAccessLoading={handleIsApiAccessLoading}
        />
        {isAppInstalled && showPropertyDropdownAndContentTypeSection() && (
          <>
            <Splitter />
            <MapAccountPropertySection
              accountsSummaries={accountsSummaries}
              parameters={parameters}
              onIsValidAccountProperty={handleIsValidAccountProperty}
              mergeSdkParameters={mergeSdkParameters}
              originalPropertyId={originalParameters.propertyId ?? ''}
              isApiAccessLoading={isApiAccessLoading}
            />
            <Splitter />
            <AssignContentTypeSection
              mergeSdkParameters={mergeSdkParameters}
              onIsValidContentTypeAssignment={handleIsValidContentTypeAssignment}
              parameters={parameters}
              currentEditorInterface={currentEditorInterface}
              originalContentTypes={originalParameters.contentTypes ?? {}}
              originalContentTypeRules={normalizeContentTypeRules(
                originalParameters.contentTypeRules,
                originalParameters.contentTypes
              )}
              showPatternValidation={showContentTypeValidation}
            />
          </>
        )}

        <Splitter />
        <HyperLink
          body="Questions or concerns? Contact support."
          substring="Contact support."
          hyperLinkHref="https://www.contentful.com/support/?utm_source=webapp&utm_medium=help-menu&utm_campaign=in-app-help"
          icon={<ExternalLinkIcon />}
          alignIcon="end"
        />
      </Box>

      <GoogleAnalyticsIcon />
    </>
  );
}
