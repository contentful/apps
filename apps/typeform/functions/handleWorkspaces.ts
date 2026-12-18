import type {
  FunctionEventContext,
  FunctionEventHandler,
  FunctionTypeEnum,
  AppActionRequest,
} from '@contentful/node-apps-toolkit';
import { BASE_URL } from './helpers/constants';
import { getOAuthSdk } from './helpers/oauth';

type AppActionParameters = Record<string, never>;

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  _event: AppActionRequest<'Custom', AppActionParameters>,
  context: FunctionEventContext
) => {
  let accessToken: string;

  try {
    ({ accessToken } = await getOAuthSdk(context).token());
  } catch (error) {
    console.error('Failed to get the Typeform access token:', error);
    return { status: 401, body: { message: 'Typeform account is not connected.' } };
  }

  const response = await fetch(`${BASE_URL}/workspaces`, {
    headers: {
      Authorization: 'Bearer ' + accessToken,
    },
  });

  if (!response.ok) {
    let details: unknown;

    try {
      details = await response.json();
    } catch (e) {
      details = 'Details could not be parsed';
    }

    return {
      status: response.status,
      body: { message: `Non-200 (${response.status}) response for GET Request`, details },
    };
  }

  return {
    status: 200,
    body: { workspaces: await response.json() },
  };
};
