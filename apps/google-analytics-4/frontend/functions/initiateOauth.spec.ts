import { describe, expect, it, vi } from 'vitest';
import { handler } from './initiateOauth';
import { callAction, makeSdk } from './test/helpers';

describe('initiateOauth', () => {
  it('returns the authorize url', async () => {
    const result = await callAction(handler, { context: { oauthSdk: makeSdk() } });
    expect(result).toEqual({ authorizeUrl: 'https://accounts.google.com/o/oauth2/auth' });
  });

  it('returns an error when the sdk throws', async () => {
    const sdk = makeSdk({ init: vi.fn().mockRejectedValue(new Error('boom')) });
    const result = await callAction(handler, { context: { oauthSdk: sdk } });
    expect(result).toMatchObject({ errors: { errorType: 'Unexpected', status: 500 } });
  });

  it('returns an error when oauthSdk is missing', async () => {
    const result = await callAction(handler);
    expect(result).toMatchObject({ errors: { errorType: 'Unexpected', status: 500 } });
  });
});
