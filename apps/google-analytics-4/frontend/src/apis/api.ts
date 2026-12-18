import { ContentfulContext, RunReportParamsType } from '../types';
import {
  ApiErrorType,
  ZRunReportData,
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
import { CMAClient } from '@contentful/app-sdk';

const ZAccountSummariesResponse = z.object({ accountSummaries: ZAccountSummaries });

// App action parameters are strings; list values are sent comma-separated.
function toActionParameters(params: RunReportParamsType): Record<string, string> {
  const result: Record<string, string> = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    result[key] = Array.isArray(value) ? value.join(',') : String(value);
  });
  return result;
}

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
  readonly contentfulContext: ContentfulContext;
  readonly cma: CMAClient;

  constructor(contentfulContext: ContentfulContext, cma: CMAClient) {
    this.contentfulContext = contentfulContext;
    this.cma = cma;
  }

  async listAccountSummaries(): Promise<AccountSummaries> {
    const { accountSummaries } = await this.callAction(
      ACTION_IDS.listAccountSummaries,
      {},
      ZAccountSummariesResponse
    );
    return accountSummaries;
  }

  async runReports(params: RunReportParamsType): Promise<RunReportData> {
    return await this.callAction(ACTION_IDS.runReport, toActionParameters(params), ZRunReportData);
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
    return json as z.infer<S>;
  }
}
