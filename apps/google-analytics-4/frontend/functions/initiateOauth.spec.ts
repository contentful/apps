import { describe, expect, it, vi } from 'vitest';
import { handler } from './initiateOauth';
import { callAction, makeSdk } from './test/helpers';

describe('initiateOauth', () => {
  it('returns the authorize url with offline access and consent', async () => {
    const result = (await callAction(handler, { context: { oauthSdk: makeSdk() } })) as {
      authorizeUrl: string;
    };
    const url = new URL(result.authorizeUrl);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/auth');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
  });

  it('keeps the parameters the SDK set', async () => {
    const sdk = makeSdk({
      init: vi.fn().mockResolvedValue({
        authorizeUrl:
          'https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=id&scope=a+b&state=s&code_challenge=c',
      }),
    });
    const result = (await callAction(handler, { context: { oauthSdk: sdk } })) as {
      authorizeUrl: string;
    };
    const params = new URL(result.authorizeUrl).searchParams;
    expect(params.get('client_id')).toBe('id');
    expect(params.get('scope')).toBe('a b');
    expect(params.get('state')).toBe('s');
    expect(params.get('code_challenge')).toBe('c');
    expect(params.getAll('access_type')).toEqual(['offline']);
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
