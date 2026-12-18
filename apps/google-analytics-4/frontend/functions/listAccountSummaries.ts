import type { FunctionEventHandler, FunctionTypeEnum } from '@contentful/node-apps-toolkit';
import { ERROR_TYPE_MAP, FunctionError, toErrorResponse } from './lib/errors';
import { getAccessToken, googleFetch, isRecord } from './lib/googleRest';

const ADMIN_API = 'https://analyticsadmin.googleapis.com/v1beta/accountSummaries';
const PAGE_SIZE = 200;
const MAX_PAGES = 50;

const str = (value: unknown) => (typeof value === 'string' ? value : '');

function malformed(): FunctionError {
  return new FunctionError(
    'Google returned an unexpected response.',
    ERROR_TYPE_MAP.malformedApiResponse,
    502
  );
}

function normalizeSummary(raw: unknown) {
  if (!isRecord(raw)) throw malformed();
  const properties = raw.propertySummaries ?? [];
  if (!Array.isArray(properties)) throw malformed();
  return {
    name: str(raw.name),
    account: str(raw.account),
    displayName: str(raw.displayName),
    propertySummaries: properties.map((property: unknown) => {
      if (!isRecord(property)) throw malformed();
      return {
        property: str(property.property),
        displayName: str(property.displayName),
        propertyType: str(property.propertyType),
      };
    }),
  };
}

// Functions must return an object, so the list is wrapped; the frontend unwraps it.
export const handler: FunctionEventHandler<FunctionTypeEnum.AppActionCall> = async (
  _event,
  context
) => {
  try {
    const token = await getAccessToken(context);
    const accountSummaries: ReturnType<typeof normalizeSummary>[] = [];
    let pageToken: string | undefined;

    for (let page = 0; page < MAX_PAGES; page++) {
      const query = `pageSize=${PAGE_SIZE}${
        pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''
      }`;
      const body = await googleFetch(`${ADMIN_API}?${query}`, { method: 'GET' }, token);
      const items = body.accountSummaries ?? [];
      if (!Array.isArray(items)) throw malformed();
      accountSummaries.push(...items.map(normalizeSummary));

      pageToken =
        typeof body.nextPageToken === 'string' && body.nextPageToken
          ? body.nextPageToken
          : undefined;
      if (!pageToken) break;
    }

    return { accountSummaries };
  } catch (error) {
    return toErrorResponse(error);
  }
};
