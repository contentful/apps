import { describe, expect, it } from 'vitest';
import { ERROR_TYPE_MAP, FunctionError, errorResponse, toErrorResponse } from './errors';

describe('errors', () => {
  it('builds the existing response shape', () => {
    expect(errorResponse(ERROR_TYPE_MAP.notConnected, 'msg', 401)).toEqual({
      errors: { details: null, errorType: 'NotConnected', message: 'msg', status: 401 },
    });
  });

  it('maps a FunctionError', () => {
    const error = new FunctionError('nope', ERROR_TYPE_MAP.propertyAccessDenied, 403, { a: 1 });
    expect(toErrorResponse(error)).toEqual({
      errors: {
        details: { a: 1 },
        errorType: 'PropertyAccessDenied',
        message: 'nope',
        status: 403,
      },
    });
  });

  it('hides the text of unknown errors', () => {
    const response = toErrorResponse(new Error('Bearer secret-token leaked'));
    expect(response.errors.errorType).toBe('Unexpected');
    expect(response.errors.status).toBe(500);
    expect(JSON.stringify(response)).not.toContain('secret-token');
  });
});
