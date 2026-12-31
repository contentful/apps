import type { FunctionEventHandler, FunctionTypeEnum } from '@contentful/node-apps-toolkit';
import { vi } from 'vitest';
import type { OAuthSDK } from '../lib/oauth';

type ActionHandler = FunctionEventHandler<FunctionTypeEnum.AppActionCall>;

export function makeSdk(overrides: Partial<OAuthSDK> = {}): OAuthSDK {
  return {
    init: vi.fn().mockResolvedValue({ authorizeUrl: 'https://accounts.google.com/o/oauth2/auth' }),
    exchange: vi.fn().mockResolvedValue({}),
    token: vi.fn().mockResolvedValue({ accessToken: 'secret-access-token' }),
    revoke: vi.fn().mockResolvedValue({}),
    ...overrides,
  };
}

export function callAction(
  handler: ActionHandler,
  options: { body?: unknown; context?: Record<string, unknown> } = {}
) {
  const event = { body: options.body ?? {} } as unknown as Parameters<ActionHandler>[0];
  const context = {
    spaceId: 'space',
    environmentId: 'master',
    appInstallationParameters: {},
    ...options.context,
  } as unknown as Parameters<ActionHandler>[1];
  return Promise.resolve(handler(event, context));
}
