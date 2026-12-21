import { afterEach, describe, expect, it, vi } from 'vitest';
import { handler } from './listAccountSummaries';
import { callAction, makeSdk, stubFetch } from './test/helpers';
import page1 from './test/fixtures/accountSummariesPage1.json';
import page2 from './test/fixtures/accountSummariesPage2.json';
import error401 from './test/fixtures/googleError401.json';
import error403 from './test/fixtures/googleError403.json';

afterEach(() => vi.unstubAllGlobals());

const run = () => callAction(handler, { context: { oauthSdk: makeSdk() } });

describe('listAccountSummaries', () => {
  it('returns a single page in the existing shape', async () => {
    const calls = stubFetch({ body: { accountSummaries: page1.accountSummaries } });
    expect(await run()).toEqual({
      accountSummaries: [
        {
          name: 'accountSummaries/100',
          account: 'accounts/100',
          displayName: 'Account One',
          propertySummaries: [
            {
              property: 'properties/1001',
              displayName: 'Site A',
              propertyType: 'PROPERTY_TYPE_ORDINARY',
            },
          ],
        },
      ],
    });
    expect(calls[0].url).toBe(
      'https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200'
    );
  });

  it('follows nextPageToken and defaults missing propertySummaries', async () => {
    const calls = stubFetch({ body: page1 }, { body: page2 });
    const result = (await run()) as {
      accountSummaries: { name: string; propertySummaries: unknown[] }[];
    };
    expect(result.accountSummaries.map((a) => a.name)).toEqual([
      'accountSummaries/100',
      'accountSummaries/200',
    ]);
    expect(result.accountSummaries[1].propertySummaries).toEqual([]);
    expect(calls[1].url).toContain('pageToken=page-2-token');
  });

  it('fails instead of silently dropping accounts past 50 pages', async () => {
    const pages = Array.from({ length: 50 }, () => ({
      body: { accountSummaries: [], nextPageToken: 'more' },
    }));
    const calls = stubFetch(...pages);
    const result = await run();
    expect(calls).toHaveLength(50);
    expect(result).toMatchObject({
      errors: { errorType: 'Unknown', status: 502, message: expect.stringContaining('Too many') },
    });
    expect(result).not.toHaveProperty('accountSummaries');
  });

  it('returns an empty list when there are no accounts', async () => {
    stubFetch({ body: {} });
    expect(await run()).toEqual({ accountSummaries: [] });
  });

  it('maps malformed items', async () => {
    stubFetch({ body: { accountSummaries: ['nope'] } });
    expect(await run()).toMatchObject({ errors: { errorType: 'MalformedApiResponse' } });
  });

  it.each([
    [401, error401, 'NotConnected'],
    [403, error403, 'PropertyAccessDenied'],
    [500, {}, 'Unknown'],
  ])('maps HTTP %i', async (status, body, errorType) => {
    stubFetch({ status, body });
    expect(await run()).toMatchObject({ errors: { errorType, status } });
  });

  it('returns notConnected when the token cannot be read', async () => {
    const sdk = makeSdk({ token: vi.fn().mockRejectedValue(new Error('x')) });
    expect(await callAction(handler, { context: { oauthSdk: sdk } })).toMatchObject({
      errors: { errorType: 'NotConnected', status: 401 },
    });
  });
});
