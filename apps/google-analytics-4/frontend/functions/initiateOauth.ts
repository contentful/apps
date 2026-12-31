import type { FunctionEventHandler, FunctionTypeEnum } from '@contentful/node-apps-toolkit';
import { toErrorResponse } from './lib/errors';
import { requireOauthSdk } from './lib/oauth';

/**
 * Google returns a refresh token only for `access_type=offline`, and again on a reconnect only
 * with `prompt=consent`. The SDK appends its own query to the stored `authorizeUrl`, so these
 * cannot live in the provider config.
 */
const GOOGLE_AUTHORIZE_PARAMS = { access_type: 'offline', prompt: 'consent' } as const;

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  _event,
  context
) => {
  try {
    const { authorizeUrl } = await requireOauthSdk(context).init();
    const url = new URL(authorizeUrl);
    Object.entries(GOOGLE_AUTHORIZE_PARAMS).forEach(([name, value]) =>
      url.searchParams.set(name, value)
    );
    return { authorizeUrl: url.toString() };
  } catch (error) {
    return toErrorResponse(error);
  }
};
