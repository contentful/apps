import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDateArray,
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
