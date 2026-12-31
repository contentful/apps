import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDateArray,
  parseDateBound,
  parseRequestDate,
  todayInTimeZone,
  buildDateFromGADateFormat,
  formatGADate,
  parseDate,
  standardizeDate,
  supplementDates,
} from './reportDates';

const row = (date: string, value: string) => ({
  dimensionValues: [{ value: date }],
  metricValues: [{ value }],
});

describe('date helpers', () => {
  it('standardizes to UTC midnight', () => {
    expect(standardizeDate('2026-04-06T15:30:00Z').toISOString()).toBe('2026-04-06T00:00:00.000Z');
  });

  it('parses and formats', () => {
    const date = new Date('2026-04-06T00:00:00Z');
    expect(parseDate(date)).toBe('2026-04-06');
    expect(formatGADate(date)).toBe('20260406');
    expect(buildDateFromGADateFormat('20260406').toISOString()).toBe('2026-04-06T00:00:00.000Z');
  });
});

describe('buildDateArray', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('lists every day inclusive', () => {
    expect(buildDateArray('2026-04-01', '2026-04-03').map(parseDate)).toEqual([
      '2026-04-01',
      '2026-04-02',
      '2026-04-03',
    ]);
  });

  it('crosses month and year boundaries', () => {
    expect(buildDateArray('2025-12-30', '2026-01-02').map(parseDate)).toEqual([
      '2025-12-30',
      '2025-12-31',
      '2026-01-01',
      '2026-01-02',
    ]);
  });

  it('defaults to the last 7 days through today', () => {
    const dates = buildDateArray().map(parseDate);
    expect(dates[0]).toBe('2026-04-03');
    expect(dates[dates.length - 1]).toBe('2026-04-10');
  });
});

describe('supplementDates', () => {
  it('fills missing days with zero and keeps found rows', () => {
    const dates = buildDateArray('2026-04-01', '2026-04-03');
    expect(supplementDates([row('20260402', '5')], dates)).toEqual([
      row('20260401', '0'),
      row('20260402', '5'),
      row('20260403', '0'),
    ]);
  });

  it('fills everything when there are no rows', () => {
    const dates = buildDateArray('2026-04-01', '2026-04-02');
    expect(supplementDates([], dates)).toEqual([row('20260401', '0'), row('20260402', '0')]);
  });
});

describe('request dates', () => {
  it('accepts unpadded and padded dates', () => {
    expect(parseDateBound('2026-4-6').google).toBe('2026-04-06');
    expect(parseDateBound('2026-04-06').google).toBe('2026-04-06');
    expect(parseRequestDate('2026-1-5').toISOString()).toBe('2026-01-05T00:00:00.000Z');
  });

  it.each(['', 'today', '7daysAgo', '2026-13-01', '2026-02-30', '2026-4-6T00:00', '26-4-6'])(
    'rejects %j',
    (value) => {
      expect(() => parseRequestDate(value)).toThrow();
    }
  );

  it('builds a 365 day inclusive range', () => {
    expect(buildDateArray('2025-4-7', '2026-4-6')).toHaveLength(365);
  });

  it('allows ranges up to the 3700 day limit and rejects longer ones with a clear message', () => {
    expect(buildDateArray('2016-4-1', '2026-4-6').length).toBeGreaterThan(3600);
    expect(() => buildDateArray('2010-1-1', '2026-1-1')).toThrow(/3700 days or fewer/);
    expect(() => buildDateArray('2010-1-1', '2026-1-1')).toThrow(
      expect.objectContaining({ errorType: 'InvalidDateRange' })
    );
  });

  it('parses Google relative dates', () => {
    expect(parseDateBound('today')).toMatchObject({ kind: 'relative', google: 'today' });
    expect(parseDateBound('yesterday')).toMatchObject({ daysAgo: 1, google: '1daysAgo' });
    expect(parseDateBound('28daysAgo')).toMatchObject({ daysAgo: 28, google: '28daysAgo' });
    expect(parseDateBound('0daysAgo').google).toBe('today');
    expect(() => parseDateBound('3701daysAgo')).toThrow(/3700 days or fewer/);
  });

  it('resolves relative dates against the given day', () => {
    const today = parseRequestDate('2026-4-11');
    expect(buildDateArray('2daysAgo', 'today', today).map(parseDate)).toEqual([
      '2026-04-09',
      '2026-04-10',
      '2026-04-11',
    ]);
  });

  it('finds the day it is in a time zone, falling back to UTC', () => {
    const now = new Date('2026-04-10T12:00:00Z');
    expect(parseDate(todayInTimeZone('Pacific/Auckland', now))).toBe('2026-04-11');
    expect(parseDate(todayInTimeZone('America/Los_Angeles', now))).toBe('2026-04-10');
    expect(parseDate(todayInTimeZone('Not/AZone', now))).toBe('2026-04-10');
    expect(parseDate(todayInTimeZone(undefined, now))).toBe('2026-04-10');
  });

  describe.each(['America/Los_Angeles', 'Pacific/Auckland', 'UTC'])('in time zone %s', (zone) => {
    const original = process.env.TZ;
    beforeEach(() => {
      process.env.TZ = zone;
    });
    afterEach(() => {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    });

    it('produces identical days for unpadded input', () => {
      expect(buildDateArray('2026-3-7', '2026-3-10').map(parseDate)).toEqual([
        '2026-03-07',
        '2026-03-08',
        '2026-03-09',
        '2026-03-10',
      ]);
    });
  });
});
