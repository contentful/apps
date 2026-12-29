import type {
  FunctionEventContext,
  FunctionEventHandler,
  FunctionTypeEnum,
  AppActionRequest,
} from '@contentful/node-apps-toolkit';
import { getOAuthSdk } from './helpers/oauth';

type CompleteOauthParameters = {
  code: string;
  state: string;
};

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  event: AppActionRequest<'Custom', CompleteOauthParameters>,
  context: FunctionEventContext
) => {
  const { code, state } = event.body;

  if (!code) {
    return { status: 400, body: { message: 'No code was provided' } };
  }

  const { success } = await getOAuthSdk(context).exchange({ code, state });

  if (!success) {
    console.error('Typeform token exchange failed');
    throw new Error('Typeform token exchange failed');
  }

  return { status: 200, body: {} };
};
