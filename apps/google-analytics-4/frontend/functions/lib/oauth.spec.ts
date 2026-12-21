import { describe, expect, it } from 'vitest';
import { requireOauthSdk } from './oauth';
import { makeSdk } from '../test/helpers';

describe('requireOauthSdk', () => {
  it('returns the sdk when present', () => {
    const sdk = makeSdk();
    expect(requireOauthSdk({ oauthSdk: sdk })).toBe(sdk);
  });

  it.each([
    ['empty context', {}],
    ['undefined context', undefined],
    ['null context', null],
    ['empty sdk', { oauthSdk: {} }],
    ['partial sdk', { oauthSdk: { init: () => undefined } }],
    ['non-object sdk', { oauthSdk: 'sdk' }],
  ])('throws an unexpected error for %s', (_label, context) => {
    expect(() => requireOauthSdk(context)).toThrow('OAuth is not available');
  });
});
