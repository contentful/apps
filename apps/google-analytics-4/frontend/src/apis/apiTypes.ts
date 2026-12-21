import { z } from 'zod';
import { ERROR_TYPE_MAP as FUNCTION_ERROR_TYPE_MAP } from '../../functions/lib/errors';

export type Headers = Record<string, string>;

export const ZCredentials = z.object({
  status: z.string(),
});
export type Credentials = z.infer<typeof ZCredentials>;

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

export const ERROR_TYPE_MAP = {
  ...FUNCTION_ERROR_TYPE_MAP,
  // Lambda errors, removed with the lambda
  disabledAdminApi: 'DisabledAdminApi',
  disabledDataApi: 'DisabledDataApi',
  noAccountsOrPropertiesFound: 'NoAccountsOrPropertiesFound',
  invalidServiceAccount: 'InvalidServiceAccount',
  invalidServiceAccountKey: 'InvalidServiceAccountKey',
  missingServiceAccountKeyFile: 'MissingServiceAccountKeyFile',
} as const;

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

export function isApiErrorType(error: any): error is ApiErrorType {
  return ZApiError.safeParse(error).success;
}
