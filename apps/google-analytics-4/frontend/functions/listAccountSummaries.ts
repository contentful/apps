import type { FunctionEventHandler, FunctionTypeEnum } from '@contentful/node-apps-toolkit';
import { ERROR_TYPE_MAP, FunctionError, malformedResponse, toErrorResponse } from './lib/errors';
import { getAccessToken, googleFetch } from './lib/googleRest';
import { isRecord } from './lib/json';

const ADMIN_API = 'https://analyticsadmin.googleapis.com/v1beta/accountSummaries';
const PAGE_SIZE = 200;
const MAX_PAGES = 50;

const str = (value: unknown) => (typeof value === 'string' ? value : '');

function normalizeSummary(raw: unknown) {
  if (!isRecord(raw)) throw malformedResponse();
  const properties = raw.propertySummaries ?? [];
  if (!Array.isArray(properties)) throw malformedResponse();
  return {
    name: str(raw.name),
    account: str(raw.account),
    displayName: str(raw.displayName),
    propertySummaries: properties.map((property: unknown) => {
      if (!isRecord(property)) throw malformedResponse();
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
      if (!Array.isArray(items)) throw malformedResponse();
      accountSummaries.push(...items.map(normalizeSummary));

      pageToken =
        typeof body.nextPageToken === 'string' && body.nextPageToken
          ? body.nextPageToken
          : undefined;
      if (!pageToken) return { accountSummaries };
    }

    // Never return a silently truncated list: the property the user needs may be missing.
    throw new FunctionError(
      `Too many Google Analytics accounts to load (more than ${MAX_PAGES * PAGE_SIZE}).`,
      ERROR_TYPE_MAP.unknown,
      502
    );
  } catch (error) {
    return toErrorResponse(error);
  }
};
