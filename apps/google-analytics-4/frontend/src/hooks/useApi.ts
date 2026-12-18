import { useCMA, useSDK } from '@contentful/react-apps-toolkit';
import { useMemo } from 'react';
import { Api } from '../apis/api';
import { contentfulContext } from '../helpers/contentfulContext';

export function useApi(): Api {
  const cma = useCMA();
  const sdk = useSDK();

  return useMemo(() => new Api(contentfulContext(sdk), cma), [cma, sdk]);
}
