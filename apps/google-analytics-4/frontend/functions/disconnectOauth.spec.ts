import { describe, expect, it, vi } from 'vitest';
import { handler } from './disconnectOauth';
import { callAction, makeSdk } from './test/helpers';

describe('disconnectOauth', () => {
  it('revokes the connection', async () => {
    const sdk = makeSdk();
    const result = await callAction(handler, { context: { oauthSdk: sdk } });
    expect(sdk.revoke).toHaveBeenCalledOnce();
    expect(result).toEqual({ connected: false });
  });

  it('returns an error when revoke fails', async () => {
    const sdk = makeSdk({ revoke: vi.fn().mockRejectedValue(new Error('boom')) });
    const result = await callAction(handler, { context: { oauthSdk: sdk } });
    expect(result).toMatchObject({ errors: { errorType: 'Unexpected', status: 500 } });
  });

  it('returns an error when oauthSdk is missing', async () => {
    expect(await callAction(handler)).toMatchObject({ errors: { errorType: 'Unexpected' } });
  });
});
