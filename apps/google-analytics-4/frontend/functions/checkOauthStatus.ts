import type { FunctionEventHandler, FunctionTypeEnum } from '@contentful/node-apps-toolkit';
import { getOauthSdk } from './lib/oauth';

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  _event,
  context
) => {
  const sdk = getOauthSdk(context);
  if (!sdk) return { connected: false };
  try {
    await sdk.token();
    return { connected: true };
  } catch {
    return { connected: false };
  }
};
