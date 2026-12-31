import type {
  AppActionRequest,
  FunctionEventHandler,
  FunctionTypeEnum,
} from '@contentful/node-apps-toolkit';
import { ERROR_TYPE_MAP, FunctionError, malformedResponse, toErrorResponse } from './lib/errors';
import { getAccessToken, googleFetch } from './lib/googleRest';
import { isRecord } from './lib/json';
import {
  buildDateArray,
  parseDateBound,
  supplementDates,
  todayInTimeZone,
  type ReportRow,
} from './lib/reportDates';

const DATA_API = 'https://analyticsdata.googleapis.com/v1beta';
const PROPERTY_ID = /^properties\/\d+$/;
const FIELD_NAME = /^[A-Za-z][A-Za-z0-9_:]*$/;
const MATCH_DIMENSIONS = ['unifiedPagePathScreen', 'pagePathPlusQueryString'] as const;
const MATCH_TYPES = ['EXACT', 'PARTIAL_REGEXP'] as const;
const DEFAULT_DIMENSIONS = ['date'];
const DEFAULT_METRICS = ['screenPageViews', 'totalUsers', 'screenPageViewsPerUser'];

interface RunReportParams {
  slug: string;
  matchDimension?: string;
  matchType?: string;
  startDate?: string;
  endDate?: string;
  dimensions?: string;
  metrics?: string;
}

const invalid = (message: string) =>
  new FunctionError(message, ERROR_TYPE_MAP.invalidProperty, 400);

// The property is read from the installation, never from the caller: a caller-chosen id would let
// any user of the app read any property the connected Google account can see.
function installedPropertyId(context: unknown): string {
  const parameters =
    isRecord(context) && isRecord(context.appInstallationParameters)
      ? context.appInstallationParameters
      : {};
  const { propertyId } = parameters;
  if (typeof propertyId !== 'string' || !PROPERTY_ID.test(propertyId)) {
    throw invalid('No Google Analytics property is configured for this app.');
  }
  return propertyId;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
  name: string
): T {
  if (value === undefined || value === '') return fallback;
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value))
    return value as T;
  throw invalid(`Invalid ${name}.`);
}

function fieldList(value: unknown, name: string): string[] | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const names = value.split(',').map((part) => part.trim());
  if (names.some((fieldName) => !FIELD_NAME.test(fieldName))) throw invalid(`Invalid ${name}.`);
  return names;
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function parseRows(value: unknown): ReportRow[] {
  return asArray(value).map((row) => {
    if (!isRecord(row)) throw malformedResponse();
    const dimensionValues = asArray(row.dimensionValues);
    const first = dimensionValues[0];
    if (!isRecord(first) || typeof first.value !== 'string') throw malformedResponse();
    return {
      dimensionValues: dimensionValues as ReportRow['dimensionValues'],
      metricValues: asArray(row.metricValues) as ReportRow['metricValues'],
    };
  });
}

export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  event: AppActionRequest<'Custom', RunReportParams>,
  context
) => {
  try {
    const params = (event.body ?? {}) as Partial<RunReportParams>;

    const propertyId = installedPropertyId(context);
    if (typeof params.slug !== 'string' || params.slug === '') throw invalid('Missing slug.');

    const matchDimension = oneOf(
      params.matchDimension,
      MATCH_DIMENSIONS,
      MATCH_DIMENSIONS[0],
      'match dimension'
    );
    const matchType = oneOf(params.matchType, MATCH_TYPES, MATCH_TYPES[0], 'match type');

    // custom dimensions and metrics are only used when both are given
    const customDimensions = fieldList(params.dimensions, 'dimensions');
    const customMetrics = fieldList(params.metrics, 'metrics');
    const useCustom = customDimensions && customMetrics;

    // Absolute dates are padded; relative ones (`7daysAgo`, `today`) go to Google unchanged so the
    // days are counted in the property's time zone.
    const startRaw = params.startDate || '7daysAgo';
    const endRaw = params.endDate || 'today';
    const start = parseDateBound(startRaw);
    const end = parseDateBound(endRaw);
    const usesRelativeDates = start.kind === 'relative' || end.kind === 'relative';
    // rejects an oversized range before calling Google
    buildDateArray(startRaw, endRaw);

    const token = await getAccessToken(context);
    const response = await googleFetch(
      `${DATA_API}/${propertyId}:runReport`,
      {
        method: 'POST',
        body: {
          dateRanges: [{ startDate: start.google, endDate: end.google }],
          dimensions: (useCustom ? customDimensions : DEFAULT_DIMENSIONS).map((name) => ({ name })),
          metrics: (useCustom ? customMetrics : DEFAULT_METRICS).map((name) => ({ name })),
          dimensionFilter: {
            filter: {
              fieldName: matchDimension,
              stringFilter: { matchType, value: params.slug },
            },
          },
          // `totals` counts unique users once across the whole range; summing days would not
          metricAggregations: ['TOTAL'],
          keepEmptyRows: true,
          orderBys: [{ desc: false, dimension: { dimensionName: 'date', orderType: 'NUMERIC' } }],
        },
      },
      token
    );

    const rows = parseRows(response.rows);
    const metadata = isRecord(response.metadata) ? response.metadata : {};
    // relative dates are resolved in the property's time zone, which Google reports
    const dateArray = buildDateArray(
      startRaw,
      endRaw,
      usesRelativeDates ? todayInTimeZone(metadata.timeZone) : undefined
    );

    return {
      dimensionHeaders: asArray(response.dimensionHeaders),
      metricHeaders: asArray(response.metricHeaders),
      rows: supplementDates(rows, dateArray),
      totals: asArray(response.totals),
      maximums: asArray(response.maximums),
      minimums: asArray(response.minimums),
      rowCount: typeof response.rowCount === 'number' ? response.rowCount : rows.length,
      metadata: { ...metadata, dataLossFromOtherRow: metadata.dataLossFromOtherRow === true },
      propertyQuota: response.propertyQuota ?? null,
      kind: typeof response.kind === 'string' ? response.kind : 'analyticsData#runReport',
    };
  } catch (error) {
    return toErrorResponse(error);
  }
};
