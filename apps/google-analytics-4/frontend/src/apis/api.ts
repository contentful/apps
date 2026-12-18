import { config } from '../config';
import {
  ServiceAccountKeyId,
  ServiceAccountKey,
  ContentfulContext,
  ContentfulContextHeaders,
  RunReportParamsType,
} from '../types';
import { fetchFromApi } from 'apis/fetchApi';
import {
  Headers,
  ApiErrorType,
  Credentials,
  ZRunReportData,
  ZCredentials,
  AccountSummaries,
  ZAccountSummaries,
  RunReportData,
  ERROR_TYPE_MAP,
  ZApiErrorResponse,
  ZAuthorizeUrl,
  ZConnection,
  Connection,
} from 'apis/apiTypes';
import { z } from 'zod';
import { upperFirst } from 'lodash';
import { CMAClient } from '@contentful/app-sdk';

// Must match the action ids in `contentful-app-manifest.json` (checked by a test).
export const ACTION_IDS = {
  initiateOauth: 'initiateOauthAction',
  completeOauth: 'completeOauthAction',
  checkOauthStatus: 'checkOauthStatusAction',
  disconnectOauth: 'disconnectOauthAction',
  listAccountSummaries: 'listAccountSummariesAction',
  runReport: 'runReportAction',
} as const;

export class ApiError extends Error {
  details: string;
  status: number;
  errorType: string;

  constructor(res: ApiErrorType) {
    super(res.message);
    this.errorType = res.errorType;
    this.details = res.details;
    this.status = res.status;
  }
}

export class Api {
  readonly baseUrl: string;
  readonly contentfulContext: ContentfulContext;
  readonly serviceAccountKeyId: ServiceAccountKeyId;
  readonly cma: CMAClient;

  constructor(
    contentfulContext: ContentfulContext,
    cma: CMAClient,
    serviceAccountKeyId: ServiceAccountKeyId
  ) {
    this.baseUrl = config.backendApiUrl;
    this.contentfulContext = contentfulContext;
    this.cma = cma;
    this.serviceAccountKeyId = serviceAccountKeyId;
  }

  async getServiceAccountKeyFile(): Promise<Credentials> {
    return await fetchFromApi<Credentials>(
      this.requestUrl('api/service_account_key_file'),
      ZCredentials,
      this.contentfulContext.app!,
      this.cma,
      {
        ...this.serviceAccountKeyHeaders,
        ...this.contentfulContextHeaders,
      }
    );
  }

  encodeParam = (param: any) => encodeURIComponent(param);

  appendQueryParams = (url: URL, queryParams: any) => {
    Object.entries(queryParams).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      url.searchParams.append(key, String(value));
    });
    return url;
  };

  private requestUrl(apiPath: string, queryParams?: any): URL {
    const url = `${this.baseUrl}/${apiPath}`;
    const newUrl = new URL(url);
    if (queryParams) this.appendQueryParams(newUrl, queryParams);
    return newUrl;
  }

  async listAccountSummaries(): Promise<AccountSummaries> {
    return await fetchFromApi(
      this.requestUrl('api/account_summaries'),
      ZAccountSummaries,
      this.contentfulContext.app!,
      this.cma,
      this.serviceAccountKeyHeaders
    );
  }

  // TODO: When we actually hook this up to the sidebar chart, we will need to update this type and schema (similar to the listAccountSummaries pattern)
  // It's currently typed like this to provide maximum flexibility until we actually integrate with the chart
  async runReports(params?: RunReportParamsType): Promise<RunReportData> {
    return await fetchFromApi(
      this.requestUrl('api/run_report', params),
      ZRunReportData,
      this.contentfulContext.app!,
      this.cma,
      this.serviceAccountKeyHeaders
    );
  }

  async initiateOauth(): Promise<{ authorizeUrl: string }> {
    return await this.callAction(ACTION_IDS.initiateOauth, {}, ZAuthorizeUrl);
  }

  async completeOauth(code: string, state: string): Promise<Connection> {
    return await this.callAction(ACTION_IDS.completeOauth, { code, state }, ZConnection);
  }

  async checkOauthStatus(): Promise<Connection> {
    return await this.callAction(ACTION_IDS.checkOauthStatus, {}, ZConnection);
  }

  async disconnectOauth(): Promise<Connection> {
    return await this.callAction(ACTION_IDS.disconnectOauth, {}, ZConnection);
  }

  // Calls an app action and keeps the failure branches of `fetchFromApi`.
  private async callAction<S extends z.ZodTypeAny>(
    appActionId: string,
    parameters: Record<string, string>,
    schema: S
  ): Promise<z.infer<S>> {
    let body: string;
    try {
      const response = await this.cma.appActionCall.createWithResponse(
        { appDefinitionId: this.contentfulContext.app!, appActionId },
        { parameters }
      );
      body = response.response.body;
    } catch (e) {
      throw new ApiError({
        message: e instanceof Error ? e.message : 'The request failed.',
        errorType: ERROR_TYPE_MAP.failedFetch,
        details: null,
        status: 500,
      });
    }

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch (e) {
      throw new ApiError({
        message: e instanceof Error ? e.message : 'Invalid JSON.',
        errorType: ERROR_TYPE_MAP.invalidJson,
        details: null,
        status: 500,
      });
    }

    const errorResponse = ZApiErrorResponse.safeParse(json);
    if (errorResponse.success) throw new ApiError(errorResponse.data.errors);

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new ApiError({
        message: parsed.error.message,
        errorType: ERROR_TYPE_MAP.malformedApiResponse,
        details: null,
        status: 500,
      });
    }
    return json;
  }

  private get serviceAccountKeyHeaders(): Headers {
    return {
      'X-Contentful-ServiceAccountKeyId': this.encodeServiceAccountHeaderValue(
        this.serviceAccountKeyId
      ),
    };
  }

  private get contentfulContextHeaders() {
    const headers: ContentfulContextHeaders = {};
    for (const [key, value] of Object.entries(this.contentfulContext)) {
      const headerKey = `X-Contentful-${upperFirst(key)}` as keyof ContentfulContextHeaders;
      headers[headerKey] = value;
    }

    return headers;
  }

  // stringify + base64encode the header value so it can be packaged into header safely
  private encodeServiceAccountHeaderValue(
    headerValue: ServiceAccountKeyId | ServiceAccountKey
  ): string {
    const jsonString = JSON.stringify(headerValue);
    return window.btoa(jsonString);
  }
}
