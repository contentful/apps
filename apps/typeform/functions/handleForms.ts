import type {
  FunctionEventContext,
  FunctionEventHandler,
  FunctionTypeEnum,
  AppActionRequest,
} from '@contentful/node-apps-toolkit';
import { BASE_URL } from './helpers/constants';
import { getOAuthSdk } from './helpers/oauth';

type HandleFormsParameters = {
  workspaceId: string;
};

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  event: AppActionRequest<'Custom', HandleFormsParameters>,
  context: FunctionEventContext
) => {
  const { workspaceId } = event.body;

  let accessToken: string;

  try {
    ({ accessToken } = await getOAuthSdk(context).token());
  } catch (error) {
    console.error('Failed to get the Typeform access token:', error);
    return { status: 401, body: { message: 'Typeform account is not connected.' } };
  }

  const response = await fetch(
    `${BASE_URL}/forms?page_size=200&workspace_id=${encodeURIComponent(workspaceId)}`,
    {
      headers: {
        Authorization: 'Bearer ' + accessToken,
      },
    }
  );

  if (!response.ok) {
    return {
      status: response.status,
      body: { message: `Non-200 (${response.status}) response for GET Request` },
    };
  }

  return {
    status: 200,
    body: { forms: await response.json() },
  };
};
