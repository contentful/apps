import { describe, expect, it, vi } from 'vitest';
import { handler } from './completeOauth';
import { callAction, makeSdk } from './test/helpers';

describe('completeOauth', () => {
  it('exchanges the code and state', async () => {
    const sdk = makeSdk();
    const result = await callAction(handler, {
      body: { code: 'abc', state: 'xyz' },
      context: { oauthSdk: sdk },
    });
    expect(sdk.exchange).toHaveBeenCalledWith({ code: 'abc', state: 'xyz' });
    expect(sdk.token).toHaveBeenCalled();
    expect(result).toEqual({ connected: true });
  });

  it('does not report success when the token cannot be read back', async () => {
    const sdk = makeSdk({ token: vi.fn().mockRejectedValue(new Error('no token')) });
    const result = await callAction(handler, {
      body: { code: 'abc', state: 'xyz' },
      context: { oauthSdk: sdk },
    });
    expect(sdk.exchange).toHaveBeenCalled();
    expect(result).toMatchObject({ errors: { errorType: 'NotConnected', status: 401 } });
    expect(result).not.toHaveProperty('connected');
  });

  it.each([
    { code: '', state: 'xyz' },
    { code: 'abc', state: '' },
    { code: 'abc' },
    { state: 'xyz' },
    { code: 1, state: 2 },
    {},
  ])('rejects invalid params %j without calling exchange', async (body) => {
    const sdk = makeSdk();
    const result = await callAction(handler, { body, context: { oauthSdk: sdk } });
    expect(sdk.exchange).not.toHaveBeenCalled();
    expect(result).toMatchObject({ errors: { errorType: 'Unexpected', status: 500 } });
  });

  it('returns an error without echoing the sdk failure', async () => {
    const sdk = makeSdk({ exchange: vi.fn().mockRejectedValue(new Error('bad code abc')) });
    const result = await callAction(handler, {
      body: { code: 'abc', state: 'xyz' },
      context: { oauthSdk: sdk },
    });
    expect(result).toMatchObject({ errors: { errorType: 'Unexpected' } });
    expect(JSON.stringify(result)).not.toContain('abc');
  });

  it('returns an error when oauthSdk is missing', async () => {
    const result = await callAction(handler, { body: { code: 'abc', state: 'xyz' } });
    expect(result).toMatchObject({ errors: { errorType: 'Unexpected' } });
  });
});
