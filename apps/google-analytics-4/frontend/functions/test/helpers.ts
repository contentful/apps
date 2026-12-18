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

type FetchCall = { url: string; init: RequestInit };

/** Stubs global fetch with queued responses; returns the recorded calls. */
export function stubFetch(
  ...responses: Array<{ status?: number; body?: unknown; raw?: string } | Error>
): FetchCall[] {
  const calls: FetchCall[] = [];
  const queue = [...responses];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), init });
      const next = queue.shift();
      if (!next) throw new Error('fetch called more times than stubbed');
      if (next instanceof Error) throw next;
      const text = next.raw ?? JSON.stringify(next.body ?? {});
      return new Response(text, { status: next.status ?? 200 });
    })
  );
  return calls;
}
