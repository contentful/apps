import {
  DEV_CALLBACK_ORIGIN,
  OAUTH_CALLBACK_ORIGINS,
  PROD_CALLBACK_ORIGIN,
  appOriginsFor,
  isTrustedCallbackOrigin,
} from './oauthOrigins';

describe('oauthOrigins', () => {
  it('trusts only the two ctfapps.net callback hosts', () => {
    expect(OAUTH_CALLBACK_ORIGINS).toEqual([PROD_CALLBACK_ORIGIN, DEV_CALLBACK_ORIGIN]);
    expect(isTrustedCallbackOrigin(PROD_CALLBACK_ORIGIN)).toBe(true);
    expect(isTrustedCallbackOrigin('http://localhost:3000')).toBe(false);
    expect(isTrustedCallbackOrigin('https://evil.ctfapps.net')).toBe(false);
  });

  it('lists exact https app origins, plus localhost only for the dev host', () => {
    [...appOriginsFor(PROD_CALLBACK_ORIGIN), ...appOriginsFor(DEV_CALLBACK_ORIGIN)].forEach(
      (origin) => {
        expect(origin).not.toContain('*');
        expect(new URL(origin).origin).toBe(origin);
      }
    );
    expect(appOriginsFor(PROD_CALLBACK_ORIGIN).every((o) => o.startsWith('https://'))).toBe(true);
    expect(appOriginsFor(DEV_CALLBACK_ORIGIN)).toContain('http://localhost:3000');
  });

  it('returns no app origins for any other host, including prototype keys', () => {
    expect(appOriginsFor('https://evil.test')).toEqual([]);
    expect(appOriginsFor('toString')).toEqual([]);
  });
});
