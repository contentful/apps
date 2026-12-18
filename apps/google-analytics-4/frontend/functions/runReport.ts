import type {
  AppActionRequest,
  FunctionEventHandler,
  FunctionTypeEnum,
} from '@contentful/node-apps-toolkit';
import { ERROR_TYPE_MAP, FunctionError, toErrorResponse } from './lib/errors';
import { getAccessToken, googleFetch, isRecord } from './lib/googleRest';
import {
  buildDateArray,
  parseDate,
  supplementDates,
  toGoogleDate,
  type ReportRow,
} from './lib/reportDates';

const DATA_API = 'https://analyticsdata.googleapis.com/v1beta';
const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;
const PROPERTY_ID = /^properties\/\d+$/;
const FIELD_NAME = /^[A-Za-z][A-Za-z0-9_:]*$/;
const MATCH_DIMENSIONS = ['unifiedPagePathScreen', 'pagePathPlusQueryString'] as const;
const MATCH_TYPES = ['EXACT', 'PARTIAL_REGEXP'] as const;
const DEFAULT_DIMENSIONS = ['date'];
const DEFAULT_METRICS = ['screenPageViews', 'totalUsers', 'screenPageViewsPerUser'];

interface RunReportParams {
  propertyId: string;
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

const malformed = () =>
  new FunctionError(
    'Google returned an unexpected response.',
    ERROR_TYPE_MAP.malformedApiResponse,
    502
  );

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
    if (!isRecord(row)) throw malformed();
    const dimensionValues = asArray(row.dimensionValues);
    const first = dimensionValues[0];
    if (!isRecord(first) || typeof first.value !== 'string') throw malformed();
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

    if (typeof params.propertyId !== 'string' || !PROPERTY_ID.test(params.propertyId)) {
      throw invalid('Invalid property id.');
    }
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

    const startDate = params.startDate
      ? toGoogleDate(params.startDate)
      : parseDate(new Date(Date.now() - ONE_WEEK));
    const endDate = params.endDate ? toGoogleDate(params.endDate) : 'today';
    const dateArray = buildDateArray(params.startDate, params.endDate);

    const token = await getAccessToken(context);
    const response = await googleFetch(
      `${DATA_API}/${params.propertyId}:runReport`,
      {
        method: 'POST',
        body: {
          dateRanges: [{ startDate, endDate }],
          dimensions: (useCustom ? customDimensions : DEFAULT_DIMENSIONS).map((name) => ({ name })),
          metrics: (useCustom ? customMetrics : DEFAULT_METRICS).map((name) => ({ name })),
          dimensionFilter: {
            filter: {
              fieldName: matchDimension,
              stringFilter: { matchType, value: params.slug },
            },
          },
          keepEmptyRows: true,
          orderBys: [{ desc: false, dimension: { dimensionName: 'date', orderType: 'NUMERIC' } }],
        },
      },
      token
    );

    const metadata = isRecord(response.metadata) ? response.metadata : {};

    return {
      dimensionHeaders: asArray(response.dimensionHeaders),
      metricHeaders: asArray(response.metricHeaders),
      rows: supplementDates(parseRows(response.rows), dateArray),
      totals: asArray(response.totals),
      maximums: asArray(response.maximums),
      minimums: asArray(response.minimums),
      rowCount: typeof response.rowCount === 'number' ? response.rowCount : 0,
      metadata: { ...metadata, dataLossFromOtherRow: metadata.dataLossFromOtherRow === true },
      propertyQuota: response.propertyQuota ?? null,
      kind: typeof response.kind === 'string' ? response.kind : 'analyticsData#runReport',
    };
  } catch (error) {
    return toErrorResponse(error);
  }
};
