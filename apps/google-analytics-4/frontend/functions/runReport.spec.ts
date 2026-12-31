import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from './runReport';
import { callAction, makeSdk, stubFetch } from './test/helpers';
import withViews from './test/fixtures/runReportWithViews.json';
import empty from './test/fixtures/runReportEmpty.json';
import error400 from './test/fixtures/googleError400.json';
import error401 from './test/fixtures/googleError401.json';
import error403 from './test/fixtures/googleError403.json';
import error429 from './test/fixtures/googleError429.json';

const PROPERTY = 'properties/123';
const run = (
  body: Record<string, unknown>,
  installed: Record<string, unknown> = { propertyId: PROPERTY }
) =>
  callAction(handler, {
    body: { slug: '/blog', ...body },
    context: { oauthSdk: makeSdk(), appInstallationParameters: installed },
  });

type Report = {
  rows: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[];
  [key: string]: unknown;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-04-10T12:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('runReport request', () => {
  it('builds the default request', async () => {
    const calls = stubFetch({ body: withViews });
    await run({});
    expect(calls[0].url).toBe(
      'https://analyticsdata.googleapis.com/v1beta/properties/123:runReport'
    );
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      dateRanges: [{ startDate: '7daysAgo', endDate: 'today' }],
      dimensions: [{ name: 'date' }],
      metrics: [
        { name: 'screenPageViews' },
        { name: 'totalUsers' },
        { name: 'screenPageViewsPerUser' },
      ],
      dimensionFilter: {
        filter: {
          fieldName: 'unifiedPagePathScreen',
          stringFilter: { matchType: 'EXACT', value: '/blog' },
        },
      },
      metricAggregations: ['TOTAL'],
      keepEmptyRows: true,
      orderBys: [{ desc: false, dimension: { dimensionName: 'date', orderType: 'NUMERIC' } }],
    });
  });

  it('sends Google relative dates through so Google counts days in the property time zone', async () => {
    const calls = stubFetch({ body: withViews });
    await run({ startDate: '28daysAgo', endDate: 'yesterday' });
    expect(JSON.parse(String(calls[0].init.body)).dateRanges).toEqual([
      { startDate: '28daysAgo', endDate: '1daysAgo' },
    ]);
  });

  it('zero-fills relative ranges using the property time zone', async () => {
    // 2026-04-10T12:00Z is already 2026-04-11 in Auckland
    stubFetch({ body: { ...withViews, metadata: { timeZone: 'Pacific/Auckland' } } });
    const result = (await run({ startDate: '2daysAgo', endDate: 'today' })) as Report;
    expect(result.rows.map((r) => r.dimensionValues[0].value)).toEqual([
      '20260409',
      '20260410',
      '20260411',
    ]);
  });

  it('accepts date ranges up to 3700 days', async () => {
    stubFetch({ body: withViews });
    const result = (await run({ startDate: '2016-4-1', endDate: '2026-4-6' })) as Report;
    expect(result.rows.length).toBeGreaterThan(3600);
  });

  it('rejects longer ranges with a message about the range, not the property', async () => {
    const calls = stubFetch();
    expect(await run({ startDate: '2010-1-1', endDate: '2026-1-1' })).toMatchObject({
      errors: {
        errorType: 'InvalidDateRange',
        status: 400,
        message: expect.stringContaining('3700 days'),
      },
    });
    expect(calls).toHaveLength(0);
  });

  describe('property', () => {
    it('uses the installed property and ignores the one the caller sends', async () => {
      const calls = stubFetch({ body: withViews });
      await run({ propertyId: 'properties/999' });
      expect(calls[0].url).toBe(
        'https://analyticsdata.googleapis.com/v1beta/properties/123:runReport'
      );
    });

    it.each([[{}], [{ propertyId: 'properties/abc' }], [{ propertyId: '123' }]])(
      'rejects a missing or malformed installed property %j without calling Google',
      async (installed) => {
        const calls = stubFetch();
        expect(await run({ propertyId: 'properties/999' }, installed)).toMatchObject({
          errors: { errorType: 'InvalidProperty', status: 400 },
        });
        expect(calls).toHaveLength(0);
      }
    );
  });

  it('pads unpadded custom dates and uses the requested match settings', async () => {
    const calls = stubFetch({ body: withViews });
    await run({
      startDate: '2026-4-1',
      endDate: '2026-4-6',
      matchDimension: 'pagePathPlusQueryString',
      matchType: 'PARTIAL_REGEXP',
    });
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.dateRanges).toEqual([{ startDate: '2026-04-01', endDate: '2026-04-06' }]);
    expect(body.dimensionFilter.filter.fieldName).toBe('pagePathPlusQueryString');
    expect(body.dimensionFilter.filter.stringFilter.matchType).toBe('PARTIAL_REGEXP');
  });

  it('uses custom dimensions and metrics only when both are given', async () => {
    const calls = stubFetch({ body: withViews }, { body: withViews });
    await run({ dimensions: 'date,country', metrics: 'sessions,totalUsers' });
    await run({ dimensions: 'date' });
    const both = JSON.parse(String(calls[0].init.body));
    const one = JSON.parse(String(calls[1].init.body));
    expect(both.dimensions).toEqual([{ name: 'date' }, { name: 'country' }]);
    expect(both.metrics).toEqual([{ name: 'sessions' }, { name: 'totalUsers' }]);
    expect(one.dimensions).toEqual([{ name: 'date' }]);
    expect(one.metrics).toHaveLength(3);
  });

  it.each([
    [{ slug: '' }],
    [{ matchDimension: 'other' }],
    [{ matchType: 'CONTAINS' }],
    [{ dimensions: 'date;drop', metrics: 'a' }],
  ])('rejects invalid input %j without calling Google', async (override) => {
    const calls = stubFetch();
    expect(await run(override)).toMatchObject({
      errors: { errorType: 'InvalidProperty', status: 400 },
    });
    expect(calls).toHaveLength(0);
  });

  it.each([
    [{ startDate: '2026-02-30' }],
    [{ startDate: 'lastweek' }],
    [{ startDate: '99999daysAgo' }],
  ])('rejects invalid dates %j without calling Google', async (override) => {
    const calls = stubFetch();
    expect(await run(override)).toMatchObject({
      errors: { errorType: 'InvalidDateRange', status: 400 },
    });
    expect(calls).toHaveLength(0);
  });
});

describe('runReport response', () => {
  it('zero-fills the requested range and keeps found rows', async () => {
    stubFetch({ body: withViews });
    const result = (await run({ startDate: '2026-4-1', endDate: '2026-4-5' })) as Report;
    expect(result.rows.map((r) => r.dimensionValues[0].value)).toEqual([
      '20260401',
      '20260402',
      '20260403',
      '20260404',
      '20260405',
    ]);
    expect(result.rows[1].metricValues.map((m) => m.value)).toEqual(['12', '5', '2.4']);
    expect(result.rows[0].metricValues).toEqual([{ value: '0' }]);
  });

  it('normalizes an empty REST response to the existing shape', async () => {
    stubFetch({ body: empty });
    const result = (await run({ startDate: '2026-4-1', endDate: '2026-4-2' })) as Report;
    expect(result).toMatchObject({
      totals: [],
      maximums: [],
      minimums: [],
      rowCount: 0,
      propertyQuota: null,
      kind: 'analyticsData#runReport',
      metadata: { dataLossFromOtherRow: false, currencyCode: 'USD', timeZone: 'Europe/Berlin' },
    });
    expect(result.rows).toHaveLength(2);
  });

  it('defaults rowCount to the number of returned rows', async () => {
    stubFetch({
      body: {
        rows: [{ dimensionValues: [{ value: '20260401' }], metricValues: [{ value: '1' }] }],
      },
    });
    const result = (await run({ startDate: '2026-4-1', endDate: '2026-4-2' })) as Report;
    expect(result.rowCount).toBe(1);
  });

  it('keeps a 365 day report well under 400KB', async () => {
    stubFetch({ body: withViews });
    const result = await run({ startDate: '2025-4-7', endDate: '2026-4-6' });
    expect(JSON.stringify(result).length).toBeLessThan(400 * 1024);
  });

  it('rejects rows without a date dimension', async () => {
    stubFetch({ body: { rows: [{ metricValues: [] }] } });
    expect(await run({})).toMatchObject({ errors: { errorType: 'MalformedApiResponse' } });
  });

  it.each([
    [400, error400, 'RejectedRequest'],
    [401, error401, 'NotConnected'],
    [403, error403, 'PropertyAccessDenied'],
    [429, error429, 'QuotaExceeded'],
  ])('maps HTTP %i', async (status, body, errorType) => {
    stubFetch({ status, body });
    expect(await run({})).toMatchObject({ errors: { errorType, status } });
  });

  it('returns the totals so unique users are not summed per day', async () => {
    stubFetch({ body: { ...withViews, totals: [{ metricValues: [{ value: '42' }] }] } });
    const result = (await run({ startDate: '2026-4-1', endDate: '2026-4-5' })) as Report;
    expect(result.totals).toEqual([{ metricValues: [{ value: '42' }] }]);
  });

  it('never returns the access token', async () => {
    stubFetch({ status: 403, body: error403 });
    expect(JSON.stringify(await run({}))).not.toContain('secret-access-token');
  });
});
