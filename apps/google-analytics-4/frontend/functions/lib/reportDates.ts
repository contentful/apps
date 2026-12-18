// Ported from `lambda/src/services/googleApiService.ts`.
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

// builds a standardized date array, listing all dates between start and end dates provided.
export const buildDateArray = (_startDate?: string, _endDate?: string) => {
  const startDate = _startDate || parseDate(new Date(Date.now() - ONE_WEEK));
  const endDate = _endDate || parseDate(new Date(Date.now()));

  const dates: Date[] = [];
  const date = standardizeDate(startDate);
  const end = standardizeDate(endDate);

  while (date <= end) {
    dates.push(standardizeDate(date));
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
