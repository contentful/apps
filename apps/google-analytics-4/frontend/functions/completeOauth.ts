import type {
  AppActionRequest,
  FunctionEventHandler,
  FunctionTypeEnum,
} from '@contentful/node-apps-toolkit';
import { ERROR_TYPE_MAP, FunctionError, toErrorResponse } from './lib/errors';
import { requireOauthSdk } from './lib/oauth';

interface CompleteOauthParams {
  code: string;
  state: string;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  event: AppActionRequest<'Custom', CompleteOauthParams>,
  context
) => {
  try {
    const sdk = requireOauthSdk(context);
    const { code, state } = (event.body ?? {}) as Partial<CompleteOauthParams>;
    if (!isNonEmptyString(code) || !isNonEmptyString(state)) {
      throw new FunctionError(
        'Missing authorization code or state.',
        ERROR_TYPE_MAP.unexpected,
        500
      );
    }
    await sdk.exchange({ code, state });
    // Only report success once a token can actually be read back.
    try {
      await sdk.token();
    } catch {
      throw new FunctionError(
        'Google connected, but the access token could not be read. Please try again.',
        ERROR_TYPE_MAP.notConnected,
        401
      );
    }
    return { connected: true };
  } catch (error) {
    return toErrorResponse(error);
  }
};
