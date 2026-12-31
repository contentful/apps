import { useCallback, useEffect, useRef, useState } from 'react';
import { AppExtensionSDK, AppState, EditorInterface } from '@contentful/app-sdk';
import { useSDK } from '@contentful/react-apps-toolkit';
import GoogleAnalyticsIcon from 'components/common/GoogleAnalyticsIcon';
import { styles } from 'components/config-screen/GoogleAnalyticsConfigPage/GoogleAnalyticsConfigPage.styles';
import Splitter from 'components/common/Splitter';
import ApiAccessSection, {
  AccountsState,
} from 'components/config-screen/api-access/ApiAccessSection';
import AboutSection from 'components/config-screen/header/AboutSection';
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

interface PendingSave {
  parameters: KeyValueMap;
  editorInterface: Partial<EditorInterface>;
}

export default function GoogleAnalyticsConfigPage() {
  const [accounts, setAccounts] = useState<AccountsState>({ status: 'loading' });
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(false);
  const [parameters, setParameters] = useState<KeyValueMap>({});
  const [isValidContentTypeAssignment, setIsValidContentTypeAssignment] = useState<boolean>(true);
  const [currentEditorInterface, setCurrentEditorInterface] = useState<Partial<EditorInterface>>(
    {}
  );
  const [originalParameters, setOriginalParameters] = useState<KeyValueMap>({});
  const [showContentTypeValidation, setShowContentTypeValidation] = useState<boolean>(false);
  // What the last onConfigure returned; it becomes the saved state once the platform confirms
  const pendingSave = useRef<PendingSave>();

  const sdk = useSDK<AppExtensionSDK>();

  const mergeSdkParameters = useCallback((_parameters: KeyValueMap) => {
    setParameters((previous) => ({ ...previous, ..._parameters }));
  }, []);

  // The property and content type sections only exist when the app is installed and either
  // the account has properties to pick from or a property was already saved.
  const hasProperties = accounts.status === 'ready' && accounts.accounts.length > 0;
  const showPropertySection = isAppInstalled && Boolean(hasProperties || parameters.propertyId);

  /** SDK Parameters handlers/effects **/
  useEffect(() => {
    const fetchParametersFromSdk = async () => {
      try {
        const _parameters = await sdk.app.getParameters();
        if (_parameters) {
          // Anything the user already picked wins over what was loaded
          setParameters((previous) => ({ ..._parameters, ...previous }));
          setOriginalParameters(_parameters);
        }
      } catch (e) {
        sdk.notifier.error('The saved configuration could not be loaded');
      }
    };

    fetchParametersFromSdk();
  }, [sdk]);

  useEffect(() => {
    const fetchEditorInterfaceFromSdk = async () => {
      try {
        const _currentState: AppState | null = await sdk.app.getCurrentState();
        if (_currentState) {
          setCurrentEditorInterface(_currentState.EditorInterface);
        }
      } catch (e) {
        sdk.notifier.error('The current content type assignments could not be loaded');
      }
    };

    fetchEditorInterfaceFromSdk();
  }, [sdk]);

  const handleConfigure = useCallback(async () => {
    setShowContentTypeValidation(true);

    // Validity is derived from what the user can currently see and fix
    if (showPropertySection) {
      if (!parameters.propertyId) {
        sdk.notifier.error('A valid property selection is required');
        return false;
      }

      if (!isValidContentTypeAssignment) {
        sdk.notifier.error('Invalid content types assignment');
        return false;
      }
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

    pendingSave.current = {
      parameters: parametersToSave,
      editorInterface: newEditorInterfaceAssignments,
    };

    const newAppState: AppState = {
      EditorInterface: newEditorInterfaceAssignments,
    };

    return {
      parameters: parametersToSave,
      targetState: newAppState,
    };
  }, [showPropertySection, isValidContentTypeAssignment, parameters, currentEditorInterface, sdk]);

  // part 1 of transaction
  useEffect(() => {
    sdk.app.onConfigure(() => handleConfigure());
  }, [sdk, handleConfigure]);

  /** App installation handlers/effects **/
  useEffect(() => {
    const getIsAppInstalled = async () => {
      try {
        setIsAppInstalled(await sdk.app.isInstalled());
      } catch (e) {
        sdk.notifier.error('The installation state could not be loaded');
      } finally {
        sdk.app.setReady();
      }
    };

    getIsAppInstalled();
  }, [sdk]);

  // part 2 of transaction
  useEffect(() => {
    sdk.app.onConfigurationCompleted((err) => {
      if (err) return;
      setIsAppInstalled(true);
      if (pendingSave.current) {
        setOriginalParameters(pendingSave.current.parameters);
        setCurrentEditorInterface(pendingSave.current.editorInterface);
      }
    });
  }, [sdk]);

  return (
    <>
      <Box className={styles.background} />
      <Box className={styles.body}>
        <AboutSection />
        <Splitter />
        <ApiAccessSection
          isAppInstalled={isAppInstalled}
          parameters={parameters}
          onAccountsChange={setAccounts}
        />
        {showPropertySection && (
          <>
            <Splitter />
            <MapAccountPropertySection
              accounts={accounts}
              parameters={parameters}
              mergeSdkParameters={mergeSdkParameters}
              originalPropertyId={originalParameters.propertyId ?? ''}
            />
            <Splitter />
            <AssignContentTypeSection
              mergeSdkParameters={mergeSdkParameters}
              onIsValidContentTypeAssignment={setIsValidContentTypeAssignment}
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
