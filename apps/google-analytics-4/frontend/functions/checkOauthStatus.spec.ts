import { describe, expect, it, vi } from 'vitest';
import { handler } from './checkOauthStatus';
import { callAction, makeSdk } from './test/helpers';

describe('checkOauthStatus', () => {
  it('reports connected and never returns the token', async () => {
    const result = await callAction(handler, { context: { oauthSdk: makeSdk() } });
    expect(result).toEqual({ connected: true });
    expect(JSON.stringify(result)).not.toContain('secret-access-token');
  });

  it('reports disconnected when token() throws', async () => {
    const sdk = makeSdk({ token: vi.fn().mockRejectedValue(new Error('no token')) });
    expect(await callAction(handler, { context: { oauthSdk: sdk } })).toEqual({ connected: false });
  });

  it('returns an error, not "disconnected", when oauthSdk is missing', async () => {
    expect(await callAction(handler)).toMatchObject({
      errors: { errorType: 'Unexpected', status: 500 },
    });
  });
});
