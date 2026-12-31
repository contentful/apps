import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken, googleFetch } from './googleRest';
import { makeSdk, stubFetch } from '../test/helpers';
import error401 from '../test/fixtures/googleError401.json';
import error403 from '../test/fixtures/googleError403.json';
import error400 from '../test/fixtures/googleError400.json';
import error429 from '../test/fixtures/googleError429.json';

afterEach(() => vi.unstubAllGlobals());

const rejection = async (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (e: unknown) => e
  );

describe('getAccessToken', () => {
  it('returns the access token', async () => {
    expect(await getAccessToken({ oauthSdk: makeSdk() })).toBe('secret-access-token');
  });

  it('maps token() failures to notConnected', async () => {
    const sdk = makeSdk({ token: vi.fn().mockRejectedValue(new Error('x')) });
    expect(await rejection(getAccessToken({ oauthSdk: sdk }))).toMatchObject({
      errorType: 'NotConnected',
      status: 401,
    });
  });
});

describe('googleFetch', () => {
  it('sends the bearer token and json body', async () => {
    const calls = stubFetch({ body: { ok: true } });
    const result = await googleFetch(
      'https://example.test/a',
      { method: 'POST', body: { a: 1 } },
      'tok'
    );
    expect(result).toEqual({ ok: true });
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.body).toBe('{"a":1}');
    expect(calls[0].init.headers).toMatchObject({
      Authorization: 'Bearer tok',
      'Content-Type': 'application/json',
    });
  });

  it.each([
    [401, error401, 'NotConnected', 401],
    [400, error400, 'RejectedRequest', 400],
    [403, error403, 'PropertyAccessDenied', 403],
    [429, error429, 'QuotaExceeded', 429],
    [500, {}, 'Unknown', 500],
  ])('maps HTTP %i', async (status, body, errorType, mapped) => {
    stubFetch({ status, body });
    expect(
      await rejection(googleFetch('https://example.test', { method: 'GET' }, 'tok'))
    ).toMatchObject({ errorType, status: mapped });
  });

  it.each([
    [
      'SERVICE_DISABLED detail',
      {
        error: {
          status: 'PERMISSION_DENIED',
          message: 'API disabled',
          details: [{ reason: 'SERVICE_DISABLED' }],
        },
      },
      'ApiDisabled',
    ],
    [
      'accessNotConfigured',
      { error: { message: 'API off', errors: [{ reason: 'accessNotConfigured' }] } },
      'ApiDisabled',
    ],
    [
      'rateLimitExceeded',
      { error: { message: 'Rate limit', errors: [{ reason: 'rateLimitExceeded' }] } },
      'QuotaExceeded',
    ],
    [
      'dailyLimitExceeded',
      { error: { message: 'Daily', errors: [{ reason: 'dailyLimitExceeded' }] } },
      'QuotaExceeded',
    ],
    [
      'quotaExceeded',
      { error: { message: 'Quota', errors: [{ reason: 'quotaExceeded' }] } },
      'QuotaExceeded',
    ],
    [
      'RESOURCE_EXHAUSTED status',
      { error: { message: 'Exhausted', status: 'RESOURCE_EXHAUSTED' } },
      'QuotaExceeded',
    ],
    ['an unrecognized status', { error: { message: 'Odd', status: 'ABORTED' } }, 'Unknown'],
  ])('maps 403 %s to its own error type', async (_name, body, errorType) => {
    stubFetch({ status: 403, body });
    expect(
      await rejection(googleFetch('https://example.test', { method: 'GET' }, 'tok'))
    ).toMatchObject({ errorType, status: errorType === 'QuotaExceeded' ? 429 : 403 });
  });

  it('keeps a quota or disabled-API message free of the property access wording', async () => {
    stubFetch({
      status: 403,
      body: { error: { message: 'Quota', errors: [{ reason: 'quotaExceeded' }] } },
    });
    const error = await rejection(googleFetch('https://example.test', { method: 'GET' }, 'tok'));
    expect(String((error as Error).message)).not.toContain('cannot access this property');
  });

  it('maps a failed response-body read to failedFetch', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: () => Promise.reject(new Error('stream broke')),
      }))
    );
    expect(
      await rejection(googleFetch('https://example.test', { method: 'GET' }, 'tok'))
    ).toMatchObject({ errorType: 'FailedFetch', status: 502 });
  });

  it('still maps by HTTP status when an error body cannot be read', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 401,
        text: () => Promise.reject(new Error('stream broke')),
      }))
    );
    expect(
      await rejection(googleFetch('https://example.test', { method: 'GET' }, 'tok'))
    ).toMatchObject({ errorType: 'NotConnected', status: 401 });
  });

  it('maps a thrown fetch to failedFetch', async () => {
    stubFetch(new Error('network'));
    expect(
      await rejection(googleFetch('https://example.test', { method: 'GET' }, 'tok'))
    ).toMatchObject({
      errorType: 'FailedFetch',
      status: 502,
    });
  });

  it('maps non-JSON to invalidJson', async () => {
    stubFetch({ raw: '<html>' });
    expect(
      await rejection(googleFetch('https://example.test', { method: 'GET' }, 'tok'))
    ).toMatchObject({
      errorType: 'InvalidJson',
    });
  });

  it('maps a non-object body to malformedApiResponse', async () => {
    stubFetch({ raw: '[1]' });
    expect(
      await rejection(googleFetch('https://example.test', { method: 'GET' }, 'tok'))
    ).toMatchObject({
      errorType: 'MalformedApiResponse',
    });
  });

  it('never logs the token', async () => {
    const spies = (['log', 'info', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m));
    stubFetch({ status: 401, body: error401 });
    await rejection(googleFetch('https://example.test', { method: 'GET' }, 'secret-token'));
    spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    spies.forEach((spy) => spy.mockRestore());
  });
});
