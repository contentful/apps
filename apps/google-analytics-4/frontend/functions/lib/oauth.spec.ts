import { describe, expect, it } from 'vitest';
import { getOauthSdk, requireOauthSdk } from './oauth';
import { makeSdk } from '../test/helpers';

describe('getOauthSdk', () => {
  it('returns the sdk when present', () => {
    const sdk = makeSdk();
    expect(getOauthSdk({ oauthSdk: sdk })).toBe(sdk);
  });

  it('returns null when absent', () => {
    expect(getOauthSdk({})).toBeNull();
    expect(getOauthSdk(undefined)).toBeNull();
    expect(getOauthSdk(null)).toBeNull();
  });

  it('returns null when malformed', () => {
    expect(getOauthSdk({ oauthSdk: {} })).toBeNull();
    expect(getOauthSdk({ oauthSdk: { init: () => undefined } })).toBeNull();
    expect(getOauthSdk({ oauthSdk: 'sdk' })).toBeNull();
  });
});

describe('requireOauthSdk', () => {
  it('throws an unexpected error when the sdk is missing', () => {
    expect(() => requireOauthSdk({})).toThrow('OAuth is not available');
  });
});
