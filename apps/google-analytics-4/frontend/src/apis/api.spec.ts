import { z } from 'zod';
import { rest } from 'msw';
import { server } from '../../test/mocks/api/server';
import { Api, ApiError } from './api';
import { mockCma, validServiceKeyId } from '../../test/mocks';
import { mockAccountSummary } from '../../test/mocks/api/mockData';
import { ContentfulContext } from 'types';
import { fetchFromApi } from 'apis/fetchApi';
import { runReportData } from '../../test/fixtures/MockData';

import { expect, vi } from 'vitest';

describe('fetchFromApi()', () => {
  const ZSomeSchema = z.object({ foo: z.string() });
  type SomeSchema = z.infer<typeof ZSomeSchema>;
  const url = new URL('http://example.com/foo');
  const contentfulContext = {
    app: 'appDefinitionId',
    contentType: 'contentType',
    entry: 'entryId',
    environment: 'environmentId',
    field: 'fieldId',
    location: 'app-config',
    organization: 'organizationId',
    space: 'spaceId',
    user: 'userId',
  };

  beforeEach(() => {
    server.use(
      rest.get(url.toString(), (_req, res, ctx) => {
        return res(ctx.json({ foo: 'bar' }));
      })
    );
  });

  it('returns the correctly typed data', async () => {
    const mockResponse = { foo: 'bar' };
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockResponse,
    } as Response);

    const result = await fetchFromApi<SomeSchema>(url, ZSomeSchema, contentfulContext.app, mockCma);
    expect(result).toEqual(expect.objectContaining(mockResponse));
  });

  // See https://developer.mozilla.org/en-US/docs/Web/API/fetch#exceptions
  describe('when fetch throws a TypeError', () => {
    beforeEach(() => {
      vi.spyOn(global, 'fetch').mockRejectedValue(new TypeError('boom!'));
    });
    afterEach(() => {
      vi.spyOn(global, 'fetch').mockRestore();
    });

    it('throws an ApiServerError', async () => {
      await expect(
        fetchFromApi<SomeSchema>(url, ZSomeSchema, contentfulContext.app, mockCma)
      ).rejects.toThrow(ApiError);
    });
  });

  describe('when a server error occurs', () => {
    beforeEach(() => {
      server.use(
        rest.get(url.toString(), (_req, res, ctx) => {
          return res(ctx.status(500), ctx.body('Boom!'));
        })
      );
    });

    it('throws an ApiServerError', async () => {
      await expect(
        fetchFromApi<SomeSchema>(url, ZSomeSchema, contentfulContext.app, mockCma)
      ).rejects.toThrow(ApiError);
    });
  });

  describe('when a client error occurs', () => {
    beforeEach(() => {
      server.use(
        rest.get(url.toString(), (_req, res, ctx) => {
          return res(ctx.status(400), ctx.body('Boom!'));
        })
      );
    });

    it('throws an ApiClientError', async () => {
      await expect(
        fetchFromApi<SomeSchema>(url, ZSomeSchema, contentfulContext.app, mockCma)
      ).rejects.toThrow(ApiError);
    });
  });

  describe('when the response does not parse against the schema', () => {
    beforeEach(() => {
      server.use(
        rest.get(url.toString(), (_req, res, ctx) => {
          return res(ctx.json({ bar: 'baz' }));
        })
      );
    });

    it('throws an ApiError', async () => {
      await expect(
        fetchFromApi<SomeSchema>(url, ZSomeSchema, contentfulContext.app, mockCma)
      ).rejects.toThrow(ApiError);
    });
  });

  describe('when bad JSON is sent', () => {
    beforeEach(() => {
      server.use(
        rest.get(url.toString(), (_req, res, ctx) => {
          return res(ctx.body('not json!'));
        })
      );
    });

    it('throws an ApiError', async () => {
      await expect(
        fetchFromApi<SomeSchema>(url, ZSomeSchema, contentfulContext.app, mockCma)
      ).rejects.toThrow(ApiError);
    });
  });
});

// Note: mocked http responses are set up using msw in tests/mocks/api/handler
describe('Api', () => {
  describe('getServiceAccountKeyFile()', () => {
    const contentfulContext = {
      app: 'appDefinitionId',
      contentType: 'contentType',
      entry: 'entryId',
      environment: 'environmentId',
      field: 'fieldId',
      location: 'app-config',
      organization: 'organizationId',
      space: 'spaceId',
      user: 'userId',
    };

    it('calls fetchApi with the correct parameters', async () => {
      const api = new Api(contentfulContext, mockCma, validServiceKeyId);
      const mockResponse = { status: 'active' };
      vi.spyOn(api, 'getServiceAccountKeyFile').mockResolvedValue(mockResponse);
      const result = await api.getServiceAccountKeyFile();
      expect(result).toEqual(expect.objectContaining(mockResponse));
    });
  });

  describe('listAccountSummaries()', () => {
    const contentfulContext: ContentfulContext = {
      app: 'appDefinitionId',
      contentType: 'contentType',
      entry: 'entryId',
      environment: 'environmentId',
      environmentAlias: 'master',
      field: 'fieldId',
      location: 'app-config',
      organization: 'organizationId',
      space: 'spaceId',
      user: 'userId',
    };

    it('returns a set of credentials', async () => {
      const api = new Api(contentfulContext, mockCma, validServiceKeyId);
      const mockResponse = [mockAccountSummary];
      vi.spyOn(api, 'listAccountSummaries').mockResolvedValue(mockResponse);
      const result = await api.listAccountSummaries();
      expect(result).toEqual(expect.arrayContaining([expect.objectContaining(mockAccountSummary)]));
    });
  });

  describe('runReports()', () => {
    const contentfulContext: ContentfulContext = {
      app: 'appDefinitionId',
      contentType: 'contentType',
      entry: 'entryId',
      environment: 'environmentId',
      environmentAlias: 'master',
      field: 'fieldId',
      location: 'app-config',
      organization: 'organizationId',
      space: 'spaceId',
      user: 'userId',
    };

    it('returns a set of data from ga4', async () => {
      const api = new Api(contentfulContext, mockCma, validServiceKeyId);
      vi.spyOn(api, 'runReports').mockResolvedValue(runReportData);
      const result = await api.runReports();
      expect(result).toEqual(runReportData);
    });

    it('does not append undefined advanced matching params for standard requests', () => {
      const api = new Api(contentfulContext, mockCma, validServiceKeyId);

      const url = api.appendQueryParams(new URL('http://example.com/api/run_report'), {
        propertyId: 'properties/531110338',
        slug: '/en-us/home/',
        matchDimension: undefined,
        matchType: undefined,
        startDate: '2026-04-01',
        endDate: '2026-04-07',
      });

      expect(url.searchParams.get('propertyId')).toBe('properties/531110338');
      expect(url.searchParams.get('slug')).toBe('/en-us/home/');
      expect(url.searchParams.get('matchDimension')).toBeNull();
      expect(url.searchParams.get('matchType')).toBeNull();
    });
  });
});

describe('Api app actions', () => {
  const contentfulContext: ContentfulContext = {
    app: 'appDefinitionId',
    contentType: 'contentType',
    entry: 'entryId',
    environment: 'environmentId',
    environmentAlias: 'master',
    field: 'fieldId',
    location: 'app-config',
    organization: 'organizationId',
    space: 'spaceId',
    user: 'userId',
  };

  const makeApi = (impl: () => Promise<unknown>) => {
    const createWithResponse = vi.fn(impl);
    const cma = { appActionCall: { createWithResponse } } as unknown as typeof mockCma;
    return { api: new Api(contentfulContext, cma, validServiceKeyId), createWithResponse };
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
});
