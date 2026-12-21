export const ERROR_TYPE_MAP = {
  unknown: 'Unknown',
  unexpected: 'Unexpected',
  failedFetch: 'FailedFetch',
  malformedApiResponse: 'MalformedApiResponse',
  invalidJson: 'InvalidJson',
  invalidProperty: 'InvalidProperty',
  invalidDateRange: 'InvalidDateRange',
  rejectedRequest: 'RejectedRequest',
  apiDisabled: 'ApiDisabled',
  quotaExceeded: 'QuotaExceeded',
  notConnected: 'NotConnected',
  propertyAccessDenied: 'PropertyAccessDenied',
} as const;

export type ErrorType = (typeof ERROR_TYPE_MAP)[keyof typeof ERROR_TYPE_MAP];

export type ErrorResponse = {
  errors: {
    details: unknown;
    errorType: ErrorType;
    message: string;
    status: number;
  };
};

export class FunctionError extends Error {
  readonly errorType: ErrorType;
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, errorType: ErrorType, status: number, details?: unknown) {
    super(message);
    this.name = 'FunctionError';
    this.errorType = errorType;
    this.status = status;
    this.details = details;
  }
}

export const malformedResponse = (): FunctionError =>
  new FunctionError(
    'Google returned an unexpected response.',
    ERROR_TYPE_MAP.malformedApiResponse,
    502
  );

export function errorResponse(
  errorType: ErrorType,
  message: string,
  status: number,
  details: unknown = null
): ErrorResponse {
  return { errors: { details, errorType, message, status } };
}

/**
 * Converts anything thrown into the response shape the frontend already understands.
 * Unknown errors get a fixed message: their text may contain credentials or tokens.
 */
export function toErrorResponse(error: unknown): ErrorResponse {
  if (error instanceof FunctionError) {
    return errorResponse(error.errorType, error.message, error.status, error.details ?? null);
  }
  return errorResponse(ERROR_TYPE_MAP.unexpected, 'An unexpected error occurred.', 500);
}
