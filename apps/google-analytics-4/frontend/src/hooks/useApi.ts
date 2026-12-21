import { useCMA, useSDK } from '@contentful/react-apps-toolkit';
import { useMemo } from 'react';
import { Api } from '../apis/api';

export function useApi(): Api {
  const cma = useCMA();
  const sdk = useSDK();
  const appDefinitionId = sdk.ids.app;
  if (!appDefinitionId) throw new Error('Cannot call the API without an app definition id.');

  return useMemo(() => new Api(appDefinitionId, cma), [cma, appDefinitionId]);
}
