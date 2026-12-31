import { z } from 'zod';

// The functions and the frontend share one error map.
export { ERROR_TYPE_MAP } from '../../functions/lib/errors';

const ZPropertySummary = z.object({
  property: z.string(),
  displayName: z.string(),
  propertyType: z.string(),
});
export type PropertySummary = z.infer<typeof ZPropertySummary>;

const ZAccountSummary = z.object({
  name: z.string(),
  account: z.string(),
  displayName: z.string(),
  propertySummaries: z.array(ZPropertySummary),
});
export const ZAccountSummaries = z.array(ZAccountSummary);
export type AccountSummaries = z.infer<typeof ZAccountSummaries>;

const ZRow = z.object({
  dimensionValues: z.array(
    z.object({
      value: z.string(),
      oneValue: z.string().optional(),
    })
  ),
  metricValues: z.array(
    z.object({
      value: z.string(),
      oneValue: z.string().optional(),
    })
  ),
});

export const ZRunReportData = z.object({
  dimensionHeaders: z.array(z.object({ name: z.string() })),
  metricHeaders: z.array(
    z.object({
      name: z.string(),
      type: z.string(),
    })
  ),
  rows: z.array(ZRow),
  totals: z.array(ZRow),
  maximums: z.array(ZRow),
  minimums: z.array(ZRow),
  rowCount: z.number(),
  metadata: z.object({
    currencyCode: z.string().optional(),
    dataLossFromOtherRow: z.boolean(),
    timeZone: z.string().optional(),
    _currencyCode: z.string().optional(),
    _timeZone: z.string().optional(),
  }),
  propertyQuota: z.unknown(),
  kind: z.string(),
});

export type RunReportData = z.infer<typeof ZRunReportData>;

export const ZAuthorizeUrl = z.object({ authorizeUrl: z.string() });
export const ZConnection = z.object({ connected: z.boolean() });
export type Connection = z.infer<typeof ZConnection>;

export const ZApiError = z.object({
  details: z.any(),
  errorType: z.string(),
  message: z.string(),
  status: z.number(),
});
export type ApiErrorType = z.infer<typeof ZApiError>;

export const ZApiErrorResponse = z.object({
  errors: ZApiError,
});
export type ApiErrorResponse = z.infer<typeof ZApiErrorResponse>;

export function isApiErrorType(error: unknown): error is ApiErrorType {
  return ZApiError.safeParse(error).success;
}
