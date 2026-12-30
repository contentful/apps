import { documentToHtmlString } from '@contentful/rich-text-html-renderer';
import { Document } from '@contentful/rich-text-types';
import { ContentTypeField, Entry, Fields } from '../types';
import {
  ContentTypeProps,
  EditorInterfaceProps,
  EntryProps,
  QueryOptions,
} from 'contentful-management';
import {
  BATCH_FETCHING,
  CHANGED_STATUS,
  DRAFT_STATUS,
  PUBLISHED_STATUS,
  ARCHIVED_STATUS,
  UNKNOWN_STATUS,
} from './constants';
import { BadgeVariant } from '@contentful/f36-components';
import { getCustomBooleanLabels } from './fieldEditorUtils';

export const STATUSES = [PUBLISHED_STATUS, CHANGED_STATUS, DRAFT_STATUS, ARCHIVED_STATUS];

export const getStatusFromEntry = (entry: Entry): string => {
  const { sys } = entry;
  if (!sys.publishedVersion) {
    return DRAFT_STATUS;
  }
  if (sys.version >= sys.publishedVersion + 2) {
    return CHANGED_STATUS;
  }
  if (sys.version === sys.publishedVersion + 1) {
    return PUBLISHED_STATUS;
  }
  return UNKNOWN_STATUS;
};

export const getStatusColor = (status: string): BadgeVariant => {
  switch (status) {
    case DRAFT_STATUS:
      return 'warning';
    case CHANGED_STATUS:
      return 'primary';
    case PUBLISHED_STATUS:
      return 'positive';
    default:
      return 'negative';
  }
};

export const getStatusFlags = (statusLabels: string[]) => {
  return {
    hasDraft: statusLabels.includes(DRAFT_STATUS),
    hasChanged: statusLabels.includes(CHANGED_STATUS),
    hasPublished: statusLabels.includes(PUBLISHED_STATUS),
  };
};

export const isLocationValue = (value: unknown): value is { lat: number; lon: number } => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'lat' in value &&
    'lon' in value &&
    typeof (value as any).lat === 'number' &&
    typeof (value as any).lon === 'number'
  );
};

export const isLinkValue = (value: unknown): value is { sys: { linkType: string } } => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'sys' in value &&
    'linkType' in (value as any).sys
  );
};

export const isEntryLinkValue = (
  value: unknown
): value is { sys: { linkType: 'Entry'; id: string } } =>
  isLinkValue(value) && value.sys.linkType === 'Entry' && 'id' in (value as any).sys;

export const getEntryLinkIds = (value: unknown): string[] => {
  if (isEntryLinkValue(value)) {
    return [value.sys.id];
  }

  if (Array.isArray(value)) {
    return value.filter(isEntryLinkValue).map((reference) => reference.sys.id);
  }

  return [];
};

export const getReferenceDisplayValue = (
  value: unknown,
  referenceDisplayValues: Record<string, string>
): string | null => {
  const entryIds = getEntryLinkIds(value);

  if (entryIds.length === 0) {
    return null;
  }

  const labels = entryIds.map((entryId) => referenceDisplayValues[entryId] || entryId);
  return labels.join(', ');
};

export const truncate = (str: string, max: number = 20) =>
  str.length > max ? str.slice(0, max) + ' ...' : str;

function isBasicField(field: ContentTypeField) {
  return (
    field.type === 'Symbol' ||
    field.type === 'Text' ||
    field.type === 'Integer' ||
    field.type === 'Number' ||
    field.type === 'Date'
  );
}

export const getFieldDisplayValue = (
  field: ContentTypeField | null,
  value: unknown,
  maxLength: number = 30,
  referenceDisplayValues: Record<string, string> = {}
): string => {
  if (!field) return '-';
  if (value === undefined || value === null || value === '') return '-';

  let displayValue = '-';

  if (isBasicField(field)) {
    displayValue = String(value);
  }

  if (field.type === 'Boolean') {
    const { trueLabel, falseLabel } = getCustomBooleanLabels(field.fieldControl);
    displayValue = value ? trueLabel : falseLabel;
  }

  if (field.type === 'Array' && Array.isArray(value)) {
    const count = value.length;
    if (value[0]?.sys?.linkType === 'Entry') {
      const referenceLabels = value
        .filter(isEntryLinkValue)
        .map((reference) => referenceDisplayValues[reference.sys.id] || reference.sys.id);
      displayValue =
        referenceLabels.length > 0
          ? referenceLabels.join(', ')
          : count === 1
          ? '1 reference field'
          : `${count} reference fields`;
    } else if (value[0]?.sys?.linkType === 'Asset') {
      displayValue = count === 1 ? '1 asset' : `${count} assets`;
    } else {
      displayValue = value.join(', ');
    }
  }

  if (field.type === 'Location' && isLocationValue(value)) {
    displayValue = `Lat: ${value.lat}, Lon: ${value.lon}`;
  }
  if (field.type === 'Object' && typeof value === 'object') {
    displayValue = JSON.stringify(value);
  }

  if (field.type === 'Link' && isLinkValue(value) && value.sys.linkType === 'Asset') {
    displayValue = `1 asset`;
  }
  if (field.type === 'Link' && isLinkValue(value) && value.sys.linkType === 'Entry') {
    displayValue = referenceDisplayValues[(value as any).sys.id] || `1 reference field`;
  }

  if (field.type === 'RichText' && typeof value === 'object') {
    displayValue = documentToHtmlString(value as Document);
  }

  return maxLength ? truncate(displayValue, maxLength) : displayValue;
};

export const getEntryTitle = (
  entry: Entry,
  contentType: ContentTypeProps,
  locale: string
): string => {
  let displayFieldId = contentType.displayField;
  if (!displayFieldId) return 'Untitled';

  const value = entry.fields[displayFieldId]?.[locale];
  if (value === undefined || value === null || value === '') {
    return 'Untitled';
  }
  return String(value);
};

export const getEntryUrl = (
  entry: Entry,
  spaceId: string,
  environmentId: string,
  webAppHostname: string
): string => {
  const path = `/spaces/${spaceId}/environments/${environmentId}/entries/${entry.sys.id}`;
  return `https://${webAppHostname}${path}`;
};

export const isCheckboxAllowed = (field: ContentTypeField): boolean => {
  if (!field || !field.type) return false;

  const isSingleEntryReferenceField =
    field.type === 'Link' &&
    (field.fieldControl?.widgetId === 'entryLinkEditor' ||
      field.validations.some((validation) => Array.isArray(validation.linkContentType)));
  const isMultiEntryReferenceField =
    field.type === 'Array' && field.items?.type === 'Link' && field.items?.linkType === 'Entry';
  const restrictedTypes = ['Location', 'Asset', 'Link', 'ResourceLink', 'RichText'];

  if (isSingleEntryReferenceField || isMultiEntryReferenceField) {
    return true;
  }

  if (field.type === 'Array') {
    return field.items?.type === 'Symbol';
  }

  return !restrictedTypes.includes(field.type);
};

/**
 * Returns a new fields object with the given field updated for the specified locale.
 * If the field or locale does not exist, it is created.
 */
export function updateEntryFieldLocalized(
  fields: Fields,
  fieldId: string,
  value: any,
  locale: string
) {
  const newFields = {
    ...fields,
    [fieldId]: {
      ...(fields[fieldId] || {}),
      [locale]: value,
    },
  };
  if (value === null) {
    delete newFields[fieldId][locale];
  }
  return newFields;
}

export function getEntryFieldValue(
  entry: any,
  field: { id: string; locale?: string } | null | undefined,
  defaultLocale: string
): string {
  if (!entry || !field || !field.id) {
    return 'empty field';
  }
  const fieldValue = entry.fields[field.id]?.[field.locale || defaultLocale];

  if (fieldValue === undefined || fieldValue === null) {
    return 'empty field';
  }

  return fieldValue;
}

/**
 * Processes entries in batches with configurable delays to avoid rate limiting.
 * @param entries - Array of entries to process
 * @param updateFunction - Function to call for each entry
 * @param batchSize - Number of entries to process in each batch
 * @param delayMs - Delay in milliseconds between batches
 * @returns Promise that resolves to array of results from updateFunction
 */
export async function processEntriesInBatches(
  entries: EntryProps[],
  updateFunction: (entry: EntryProps) => Promise<{
    success: boolean;
    entry: EntryProps;
  }>,
  batchSize: number,
  delayMs: number
): Promise<{ success: boolean; entry: EntryProps }[]> {
  if (entries.length === 0) {
    return [];
  }

  const results = [];

  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);

    // Process current batch
    const batchResults = await Promise.all(batch.map((entry) => updateFunction(entry)));
    results.push(...batchResults);

    // Add delay between batches (except for the last batch)
    if (i + batchSize < entries.length) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return results;
}

// Fetch entries in batches to avoid response size limits.
// `isCancelled` is checked before each batch, so a fetch nobody needs anymore stops requesting pages.
export async function fetchEntriesWithBatching(
  sdk: any,
  query: QueryOptions,
  batchSize: number,
  isCancelled: () => boolean = () => false
): Promise<{ entries: EntryProps[]; total: number }> {
  const allEntries: EntryProps[] = [];
  const { skip, limit } = query;
  let batchSkip = skip || 0;
  let total = 0;
  let hasMore = true;

  while (hasMore && !isCancelled()) {
    try {
      const batchQuery = {
        ...query,
        skip: batchSkip,
        limit: batchSize,
      };

      const response = await sdk.cma.entry.getMany({
        spaceId: sdk.ids.space,
        environmentId: sdk.ids.environment,
        query: batchQuery,
      });

      const items = response.items as EntryProps[];
      const batchTotal = response.total || 0;

      // Set total on first batch
      if (total === 0) {
        total = batchTotal;
      }

      allEntries.push(...items);

      // Check if we should continue
      hasMore =
        items.length === batchSize &&
        (limit === undefined || allEntries.length < limit) &&
        allEntries.length < total;

      batchSkip += batchSize;
    } catch (error: any) {
      // If we hit response size limit, reduce batch size and retry
      if (error.message && error.message.includes('Response size too big')) {
        if (batchSize > BATCH_FETCHING.MIN_BATCH_SIZE) {
          const newBatchSize = Math.floor(batchSize / 2);
          console.warn(
            `Response size limit hit, reducing batch size from ${batchSize} to ${newBatchSize}`
          );
          return fetchEntriesWithBatching(sdk, query, newBatchSize, isCancelled);
        } else {
          throw new Error(
            'Unable to fetch entries: response size too large even with minimal batch size'
          );
        }
      } else {
        throw error;
      }
    }
  }

  return { entries: allEntries, total };
}

export const isNumericSearch = (query: string): boolean => {
  const decimalPattern = /^-?\d*\.?\d+$/;
  const integerPattern = /^-?\d+$/;
  return decimalPattern.test(query.trim()) || integerPattern.test(query.trim());
};

export const filterEntriesByNumericSearch = (
  entries: EntryProps[],
  query: string,
  fields: ContentTypeField[],
  defaultLocale: string
): EntryProps[] => {
  return entries.filter((entry) => {
    // Search in all Symbol fields (like displayName)
    return fields.some((field) => {
      if (field.type !== 'Symbol' && field.type !== 'Integer' && field.type !== 'Number')
        return false;

      const fieldValue = entry.fields[field.id]?.[field.locale || defaultLocale];
      if (fieldValue === undefined || fieldValue === null) return false;

      // Check if the field value contains the numeric string
      return String(fieldValue).includes(query);
    });
  });
};

export const mapContentTypePropsToFields = (
  contentTypeProps: ContentTypeProps,
  editorInterface: EditorInterfaceProps,
  locales: string[]
): ContentTypeField[] => {
  const newFields: ContentTypeField[] = [];

  contentTypeProps.fields.forEach((f) => {
    const fieldControl = editorInterface?.controls?.find((c) => c.fieldId === f.id);
    if (f.localized) {
      locales.forEach((locale) => {
        newFields.push({
          contentTypeId: contentTypeProps.sys.id,
          id: f.id,
          uniqueId: `${f.id}-${locale}`,
          name: f.name,
          locale: locale,
          type: f.type,
          required: f.required,
          items: f?.items,
          validations: f.validations || [],
          fieldControl: fieldControl,
        });
      });
    } else {
      newFields.push({
        contentTypeId: contentTypeProps.sys.id,
        id: f.id,
        uniqueId: f.id,
        name: f.name,
        type: f.type,
        required: f.required,
        items: f?.items,
        validations: f.validations || [],
        fieldControl: fieldControl,
      });
    }
  });

  return newFields;
};
