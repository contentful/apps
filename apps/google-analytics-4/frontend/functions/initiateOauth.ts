import type { FunctionEventHandler, FunctionTypeEnum } from '@contentful/node-apps-toolkit';
import { toErrorResponse } from './lib/errors';
import { requireOauthSdk } from './lib/oauth';

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  _event,
  context
) => {
  try {
    const { authorizeUrl } = await requireOauthSdk(context).init();
    return { authorizeUrl };
  } catch (error) {
    return toErrorResponse(error);
  }
};
