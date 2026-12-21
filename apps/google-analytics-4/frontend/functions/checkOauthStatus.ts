import type { FunctionEventHandler, FunctionTypeEnum } from '@contentful/node-apps-toolkit';
import { toErrorResponse } from './lib/errors';
import { requireOauthSdk } from './lib/oauth';

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  _event,
  context
) => {
  try {
    // A missing sdk is a platform problem, not a missing connection: report it as an error.
    const sdk = requireOauthSdk(context);
    try {
      await sdk.token();
      return { connected: true };
    } catch {
      return { connected: false };
    }
  } catch (error) {
    return toErrorResponse(error);
  }
};
