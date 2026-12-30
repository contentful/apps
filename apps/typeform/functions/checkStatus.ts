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
  const oauthSdk = getOAuthSdk(context);

  try {
    const token = await oauthSdk.token();

    return {
      status: 200,
      body: { connected: Boolean(token) },
    };
  } catch (error) {
    console.error('Failed to get the Typeform access token:', error);

    return {
      status: 200,
      body: { connected: false },
    };
  }
};
