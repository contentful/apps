import { Api, ApiError } from './api';
import { mockCma } from '../../test/mocks';
import { mockAccountSummary } from '../../test/mocks/api/mockData';
import runReportData from '../../test/fixtures/runReportResponseHasViews.json';

import { expect, vi } from 'vitest';

describe('Api', () => {
  const makeApi = (impl: () => Promise<unknown>) => {
    const createWithResponse = vi.fn(impl);
    const cma = { appActionCall: { createWithResponse } } as unknown as typeof mockCma;
    return { api: new Api('appDefinitionId', cma), createWithResponse };
  };
  const bodyOf = (body: string) => () => Promise.resolve({ response: { body } });

  it('calls the app action with the app definition id and parameters', async () => {
    const { api, createWithResponse } = makeApi(bodyOf('{"connected":true}'));

    await expect(api.completeOauth('code', 'state')).resolves.toEqual({ connected: true });
    expect(createWithResponse).toHaveBeenCalledWith(
      { appDefinitionId: 'appDefinitionId', appActionId: 'completeOauthAction' },
      { parameters: { code: 'code', state: 'state' } }
    );
  });

  it('unwraps the account summaries list', async () => {
    const { api, createWithResponse } = makeApi(
      bodyOf(JSON.stringify({ accountSummaries: [mockAccountSummary] }))
    );

    // The schema strips fields the API does not declare (e.g. `parent`).
    const expected = [
      {
        ...mockAccountSummary,
        propertySummaries: mockAccountSummary.propertySummaries.map(
          ({ parent: _parent, ...summary }) => summary
        ),
      },
    ];
    await expect(api.listAccountSummaries()).resolves.toEqual(expected);
    expect(createWithResponse).toHaveBeenCalledWith(
      { appDefinitionId: 'appDefinitionId', appActionId: 'listAccountSummariesAction' },
      { parameters: {} }
    );
  });

  it('sends report parameters as strings and skips empty ones', async () => {
    const { api, createWithResponse } = makeApi(bodyOf(JSON.stringify(runReportData)));

    await expect(
      api.runReports({
        slug: '/home/',
        startDate: '2026-04-01',
        endDate: '2026-04-07',
        dimensions: ['date'],
        metrics: ['screenPageViews', 'activeUsers'],
        matchDimension: undefined,
        matchType: undefined,
      })
    ).resolves.toEqual(runReportData);
    expect(createWithResponse).toHaveBeenCalledWith(
      { appDefinitionId: 'appDefinitionId', appActionId: 'runReportAction' },
      {
        parameters: {
          slug: '/home/',
          startDate: '2026-04-01',
          endDate: '2026-04-07',
          dimensions: 'date',
          metrics: 'screenPageViews,activeUsers',
        },
      }
    );
  });

  it('returns the authorize url', async () => {
    const { api } = makeApi(bodyOf('{"authorizeUrl":"https://accounts.google.com/x"}'));
    await expect(api.initiateOauth()).resolves.toEqual({
      authorizeUrl: 'https://accounts.google.com/x',
    });
  });

  it('throws an ApiError for an error body', async () => {
    const { api } = makeApi(
      bodyOf(
        JSON.stringify({
          errors: { details: 'd', errorType: 'NotConnected', message: 'm', status: 401 },
        })
      )
    );
    await expect(api.checkOauthStatus()).rejects.toMatchObject({
      errorType: 'NotConnected',
      status: 401,
    });
  });

  it('throws an invalid JSON ApiError', async () => {
    const { api } = makeApi(bodyOf('not json'));
    await expect(api.checkOauthStatus()).rejects.toBeInstanceOf(ApiError);
    await expect(api.checkOauthStatus()).rejects.toMatchObject({ errorType: 'InvalidJson' });
  });

  it('throws a malformed response ApiError when the schema does not match', async () => {
    const { api } = makeApi(bodyOf('{"connected":"yes"}'));
    await expect(api.disconnectOauth()).rejects.toMatchObject({
      errorType: 'MalformedApiResponse',
    });
  });

  it('throws a failed fetch ApiError when the call rejects', async () => {
    const { api } = makeApi(() => Promise.reject(new Error('boom')));
    await expect(api.checkOauthStatus()).rejects.toMatchObject({ errorType: 'FailedFetch' });
  });

  it('returns the schema-parsed data, not the raw response', async () => {
    const { api } = makeApi(bodyOf('{"connected":true,"extra":1}'));

    await expect(api.checkOauthStatus()).resolves.toStrictEqual({ connected: true });
  });
});
