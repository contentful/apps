// Ported from `lambda/src/services/googleApiService.ts`.
import { ERROR_TYPE_MAP, FunctionError } from './errors';

const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;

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

// Frontend dates are local and unpadded (`YYYY-M-D`); interpret them as calendar days, not instants.
const REQUEST_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const MAX_RANGE_DAYS = 1000;

const invalidDate = (value: string) =>
  new FunctionError(`Invalid date: ${value}`, ERROR_TYPE_MAP.invalidProperty, 400);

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

// padded YYYY-MM-DD, the format Google expects
export const toGoogleDate = (value: string) => parseDate(parseRequestDate(value));

// builds a standardized date array, listing all dates between start and end dates provided.
export const buildDateArray = (_startDate?: string, _endDate?: string) => {
  const start = _startDate
    ? parseRequestDate(_startDate)
    : standardizeDate(new Date(Date.now() - ONE_WEEK));
  const end = _endDate ? parseRequestDate(_endDate) : standardizeDate(new Date(Date.now()));

  if ((end.getTime() - start.getTime()) / 86_400_000 > MAX_RANGE_DAYS) {
    throw new FunctionError('Date range is too large.', ERROR_TYPE_MAP.invalidProperty, 400);
  }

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
