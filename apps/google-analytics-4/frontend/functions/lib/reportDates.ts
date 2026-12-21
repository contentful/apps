// Ported from `lambda/src/services/googleApiService.ts`.
import { ERROR_TYPE_MAP, FunctionError } from './errors';

export type ReportRow = {
  dimensionValues: { value: string }[];
  metricValues: { value: string }[];
};

export const standardizeDate = (dateValue: string | Date) =>
  new Date(new Date(dateValue).setUTCHours(0, 0, 0, 0));

// extracts YYYY-MM-DD from ISO string
export const parseDate = (dateValue: Date) => dateValue.toISOString().slice(0, 10);

// returns YYYYMMDD format
export const formatGADate = (dateValue: Date) => parseDate(dateValue).split('-').join('');

// builds Date object from YYYYMMDD format
export const buildDateFromGADateFormat = (dateValue: string) =>
  new Date(
    `${dateValue.substring(0, 4)}-${dateValue.substring(4, 6)}-${dateValue.substring(6, 8)}`
  );

// Google's longest supported lookback is about ten years; the old app allowed long custom ranges.
export const MAX_RANGE_DAYS = 3700;

// Frontend dates are local and unpadded (`YYYY-M-D`); interpret them as calendar days, not instants.
const REQUEST_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
// Google's relative dates: counted in the property's time zone, so they are sent through as is.
const RELATIVE_DATE = /^(?:(today)|(yesterday)|(\d{1,4})daysAgo)$/;
const DAY_MS = 86_400_000;

const invalidDate = (value: string) =>
  new FunctionError(`Invalid date: ${value}`, ERROR_TYPE_MAP.invalidDateRange, 400);

export const parseRequestDate = (value: string): Date => {
  const match = REQUEST_DATE.exec(value);
  if (!match) throw invalidDate(value);
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw invalidDate(value);
  }
  return date;
};

export type DateBound =
  | { kind: 'absolute'; date: Date; google: string }
  | { kind: 'relative'; daysAgo: number; google: string };

/** A request date is either a calendar day (`YYYY-M-D`) or a Google relative date. */
export function parseDateBound(value: string): DateBound {
  const relative = RELATIVE_DATE.exec(value);
  if (relative) {
    const daysAgo = relative[1] ? 0 : relative[2] ? 1 : Number(relative[3]);
    if (daysAgo > MAX_RANGE_DAYS) throw rangeTooLarge();
    return { kind: 'relative', daysAgo, google: daysAgo === 0 ? 'today' : `${daysAgo}daysAgo` };
  }
  const date = parseRequestDate(value);
  return { kind: 'absolute', date, google: parseDate(date) };
}

const rangeTooLarge = () =>
  new FunctionError(
    `The date range is too large. Choose a range of ${MAX_RANGE_DAYS} days or fewer.`,
    ERROR_TYPE_MAP.invalidDateRange,
    400
  );

const resolveBound = (bound: DateBound, today: Date): Date =>
  bound.kind === 'absolute' ? bound.date : new Date(today.getTime() - bound.daysAgo * DAY_MS);

/** The calendar day it currently is in a time zone (the property's), falling back to UTC. */
export function todayInTimeZone(timeZone: unknown, now: Date = new Date()): Date {
  if (typeof timeZone === 'string' && timeZone) {
    try {
      const formatted = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(now);
      return parseRequestDate(formatted);
    } catch {
      // unknown time zone: use UTC
    }
  }
  return standardizeDate(now);
}

// builds a standardized date array, listing all dates between start and end dates provided.
export const buildDateArray = (
  _startDate?: string,
  _endDate?: string,
  today: Date = standardizeDate(new Date())
) => {
  const start = resolveBound(parseDateBound(_startDate ?? '7daysAgo'), today);
  const end = resolveBound(parseDateBound(_endDate ?? 'today'), today);

  if ((end.getTime() - start.getTime()) / DAY_MS > MAX_RANGE_DAYS) throw rangeTooLarge();

  const dates: Date[] = [];
  const date = new Date(start);

  while (date <= end) {
    dates.push(new Date(date));
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return dates;
};

// hydrate data with missing data points.
// missing data points are dates that do not have a corresponding metric value.
export const supplementDates = (rows: ReportRow[], dateArray: Date[]) =>
  dateArray.map((date): ReportRow => {
    const foundRow = rows.find(
      (row) => buildDateFromGADateFormat(row.dimensionValues[0].value).valueOf() === date.valueOf()
    );

    return foundRow
      ? { metricValues: foundRow.metricValues, dimensionValues: foundRow.dimensionValues }
      : {
          metricValues: [{ value: '0' }],
          dimensionValues: [{ value: formatGADate(date) }],
        };
  });
