import type {
  FunctionEventContext,
  FunctionEventHandler,
  FunctionTypeEnum,
  AppActionRequest,
} from '@contentful/node-apps-toolkit';
import { getOAuthSdk } from './helpers/oauth';

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  _event: AppActionRequest<'Custom', Record<string, never>>,
  context: FunctionEventContext
) => {
  const { authorizeUrl } = await getOAuthSdk(context).init();

  return {
    status: 200,
    body: { authorizationUrl: authorizeUrl },
  };
};
