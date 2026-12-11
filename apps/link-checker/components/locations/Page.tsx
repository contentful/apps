import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageAppSDK } from '@contentful/app-sdk';
import {
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  Note,
  Option,
  Paragraph,
  Select,
  Spinner,
  Table,
  Text,
  TextInput,
  TextLink,
} from '@contentful/f36-components';
import { ExternalLinkIcon } from '@contentful/f36-icons';
import { useSDK } from '@contentful/react-apps-toolkit';
import {
  defaultRangeExtractor,
  useVirtualizer,
  type Range as VirtualRange,
} from '@tanstack/react-virtual';
import { normalizeDomainPattern, urlMatchesAnyDomainPattern } from '@/utils/domainPatterns';
import { extractUrlsFromEntry, isRelativeUrl, type ExtractedUrl } from '@/utils/extractUrls';
import { getSelectedRowRange, type SelectedRowRange } from '@/utils/selectedRows';
import { type AppInstallationParameters } from './ConfigScreen';

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  const keysA = Object.keys(a as object).sort();
  const keysB = Object.keys(b as object).sort();
  if (keysA.length !== keysB.length || keysA.some((k, i) => k !== keysB[i])) return false;
  return keysA.every((k) =>
    deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])
  );
}

const CHECK_LINK_FUNCTION_ID = 'checkLink';
const FETCH_LIMIT = 1000;
const ENTRY_FETCH_LIMIT = 100;
const CHECK_CONCURRENCY = 5;
const SUPPORTED_FIELD_TYPES = ['Symbol', 'Text', 'RichText'];
const RESULTS_FLUSH_INTERVAL_MS = 200;
const ESTIMATED_ROW_HEIGHT = 64;

type LinkStatus = 'valid' | 'invalid' | 'unverified' | 'unchecked' | 'checking';

interface ContentTypeSummary {
  id: string;
  name: string;
  displayField?: string;
  fields: Array<{
    id: string;
    name: string;
    type: string;
    items?: {
      type?: string;
    };
  }>;
}

interface EntrySummary {
  sys: {
    id: string;
    contentType: { sys: { id: string } };
  };
  fields: Record<string, Record<string, unknown>>;
}

interface PageLinkResult {
  id: string;
  entryId: string;
  entryTitle: string;
  entryUrl: string;
  contentTypeId: string;
  contentTypeName: string;
  fieldId: string;
  fieldName: string;
  locale: string;
  url: string;
  resolvedUrl?: string;
  status: LinkStatus;
  statusCode?: number;
  reason?: string;
}

function isSuccessStatus(status: number): boolean {
  return status >= 200 && status < 300;
}

interface CheckLinkResponse {
  status?: number;
  error?: string;
  challenged?: boolean;
}

function toLinkStatus(response: CheckLinkResponse): LinkStatus {
  if (response.challenged) return 'unverified';
  return typeof response.status === 'number' && isSuccessStatus(response.status)
    ? 'valid'
    : 'invalid';
}

function getEntryTitle(
  entry: EntrySummary,
  contentType: ContentTypeSummary | undefined,
  defaultLocale: string
): string {
  const displayField = contentType?.displayField;
  const value = displayField ? entry.fields?.[displayField]?.[defaultLocale] : undefined;
  if (typeof value === 'string' && value.trim()) return value.trim();
  return 'Untitled';
}

function getEntryUrl(spaceId: string, environmentId: string, entryId: string): string {
  return `https://app.contentful.com/spaces/${spaceId}/environments/${environmentId}/entries/${entryId}`;
}

function buildExtractableEntry(entry: EntrySummary, contentType: ContentTypeSummary) {
  const fields = Object.fromEntries(
    contentType.fields
      .filter((field) => {
        if (SUPPORTED_FIELD_TYPES.includes(field.type)) return true;
        return field.type === 'Array' && SUPPORTED_FIELD_TYPES.includes(field.items?.type || '');
      })
      .map((field) => {
        const localizedValues = entry.fields?.[field.id] || {};
        return [
          field.id,
          {
            id: field.id,
            name: field.name || field.id,
            type: field.type === 'Array' ? field.items?.type || field.type : field.type,
            locales: Object.keys(localizedValues),
            getValue: (locale?: string) => {
              if (!locale) return undefined;
              return localizedValues[locale];
            },
          },
        ];
      })
  );

  return { fields };
}

function StatusBadge({ result }: { result: PageLinkResult }) {
  if (result.status === 'checking') {
    return <Badge variant="primary">{result.reason ?? 'Checking'}</Badge>;
  }

  if (result.status === 'valid') {
    return <Badge variant="positive">{result.statusCode ?? 'Valid'}</Badge>;
  }

  if (result.status === 'invalid') {
    return <Badge variant="negative">{result.reason ?? result.statusCode ?? 'Invalid'}</Badge>;
  }

  if (result.status === 'unverified') {
    return <Badge variant="warning">{result.reason ?? 'Unverified'}</Badge>;
  }

  return <Badge variant="warning">{result.reason ?? 'Not scanned'}</Badge>;
}

function sortResults(results: PageLinkResult[]) {
  const rank: Record<LinkStatus, number> = {
    invalid: 0,
    unverified: 1,
    checking: 2,
    unchecked: 3,
    valid: 4,
  };

  return [...results].sort((left, right) => {
    if (left.status !== right.status) {
      return rank[left.status] - rank[right.status];
    }

    return left.url.localeCompare(right.url);
  });
}

export default function Page() {
  const sdk = useSDK<PageAppSDK>();
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PageLinkResult[]>([]);
  const [progress, setProgress] = useState<{ checked: number; total: number } | null>(null);
  const [scanStats, setScanStats] = useState<{ entriesScanned: number; linksFound: number }>({
    entriesScanned: 0,
    linksFound: 0,
  });
  const [configuredContentTypes, setConfiguredContentTypes] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [hasFoundLinks, setHasFoundLinks] = useState(false);
  const [hasStartedScan, setHasStartedScan] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LinkStatus>('all');
  const [contentTypeFilter, setContentTypeFilter] = useState('all');
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const installation = (sdk.parameters.installation || {}) as AppInstallationParameters;
  const hasAssignedContentTypes = Boolean(installation.selectedContentTypeIds?.length);

  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const appDefinitionId = sdk.ids.app;
        if (!appDefinitionId || !sdk.cma?.appInstallation?.getForOrganization) return;
        const result = await sdk.cma.appInstallation.getForOrganization({
          organizationId: sdk.ids.organization,
          appDefinitionId,
        });
        const match = result.items.find(
          (item) =>
            item.sys.space.sys.id === sdk.ids.space &&
            item.sys.environment.sys.id === sdk.ids.environment
        );
        if (match && !deepEqual(match.parameters, sdk.parameters.installation)) {
          window.location.reload();
        }
      } catch {
        // Silently ignore — a failed check should never block the user.
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [sdk]);
  const explicitAllowedPatterns = (installation.allowedUrlPatterns || '')
    .split(',')
    .map((p) => normalizeDomainPattern(p))
    .filter(Boolean);
  const forbiddenPatterns = (installation.forbiddenUrlPatterns || '')
    .split(',')
    .map((p) => normalizeDomainPattern(p))
    .filter(Boolean);
  const baseUrl = (installation.baseUrl || '').trim().replace(/\/$/, '') || null;
  const allowedPatterns = explicitAllowedPatterns;

  const [pendingChecks, setPendingChecks] = useState<
    Array<{
      entryId: string;
      entryTitle: string;
      entryUrl: string;
      contentTypeId: string;
      contentTypeName: string;
      extractedUrl: ExtractedUrl;
      resolvedUrl?: string;
      urlToCheck: string;
    }>
  >([]);

  const findLinksFlushRef = useRef(0);
  const scanFlushRef = useRef(0);

  const findLinks = useCallback(async () => {
    setError(null);
    setScanNotice(null);
    setLoading(true);
    setScanning(false);
    setProgress(null);
    setResults([]);
    setPendingChecks([]);
    setScanStats({ entriesScanned: 0, linksFound: 0 });
    setHasFoundLinks(false);
    setHasStartedScan(false);

    try {
      const currentState = await (
        sdk as PageAppSDK & {
          app?: { getCurrentState: () => Promise<{ EditorInterface?: Record<string, unknown> }> };
        }
      ).app?.getCurrentState?.();
      const configuredContentTypeIds = installation.selectedContentTypeIds?.length
        ? installation.selectedContentTypeIds
        : Object.keys(currentState?.EditorInterface ?? {});

      const fetchAllContentTypes = async (): Promise<ContentTypeSummary[]> => {
        const items: ContentTypeSummary[] = [];
        let skip = 0;

        while (true) {
          const response = await sdk.cma.contentType.getMany({
            spaceId: sdk.ids.space,
            environmentId: sdk.ids.environment,
            query: { skip, limit: FETCH_LIMIT },
          });

          items.push(
            ...response.items.map((contentType: any) => ({
              id: contentType.sys.id,
              name: contentType.name,
              displayField: contentType.displayField,
              fields: contentType.fields || [],
            }))
          );
          if (!response.items || response.items.length < FETCH_LIMIT) break;
          skip += FETCH_LIMIT;
        }

        const filteredItems = items.filter((contentType) =>
          configuredContentTypeIds.includes(contentType.id)
        );

        return filteredItems.sort((a, b) => a.name.localeCompare(b.name));
      };

      const contentTypes = await fetchAllContentTypes();
      setConfiguredContentTypes(
        contentTypes.map((contentType) => ({ id: contentType.id, name: contentType.name }))
      );

      if (configuredContentTypeIds.length === 0) {
        setLoading(false);
        setResults([]);
        return;
      }

      const contentTypeMap = new Map(
        contentTypes
          .filter((contentType) =>
            contentType.fields.some((field) => {
              if (SUPPORTED_FIELD_TYPES.includes(field.type)) return true;
              return (
                field.type === 'Array' && SUPPORTED_FIELD_TYPES.includes(field.items?.type || '')
              );
            })
          )
          .map((contentType) => [contentType.id, contentType])
      );

      if (contentTypeMap.size === 0) {
        setResults([]);
        setLoading(false);
        setScanNotice(
          'The assigned content types do not contain any supported Symbol, Text, Rich Text, or matching list fields.'
        );
        return;
      }

      const resultMap = new Map<string, PageLinkResult>();
      const checksToQueue: typeof pendingChecks = [];

      let lastSeenId: string | undefined;
      let hasLoadedFirstBatch = false;
      let entriesScanned = 0;
      let linksFound = 0;
      const entryQueryBase = {
        'sys.contentType.sys.id[in]': Array.from(contentTypeMap.keys()).join(','),
        order: 'sys.id',
      };

      while (true) {
        const response = await sdk.cma.entry.getMany({
          spaceId: sdk.ids.space,
          environmentId: sdk.ids.environment,
          query: {
            limit: ENTRY_FETCH_LIMIT,
            ...entryQueryBase,
            ...(lastSeenId ? { 'sys.id[gt]': lastSeenId } : {}),
          },
        });

        const batchEntries = response.items as EntrySummary[];

        for (const entry of batchEntries) {
          const contentType = contentTypeMap.get(entry.sys.contentType.sys.id);
          if (!contentType) continue;

          const extractableEntry = buildExtractableEntry(entry, contentType);
          const extractedUrls = extractUrlsFromEntry(extractableEntry);
          entriesScanned += 1;
          linksFound += extractedUrls.length;
          const entryTitle = getEntryTitle(entry, contentType, sdk.locales.default);
          const entryUrl = getEntryUrl(sdk.ids.space, sdk.ids.environment, entry.sys.id);

          for (const extractedUrl of extractedUrls) {
            const resultId = `${entry.sys.id}-${extractedUrl.fieldId}-${extractedUrl.locale}-${extractedUrl.url}`;

            if (isRelativeUrl(extractedUrl.url)) {
              if (!baseUrl) {
                resultMap.set(resultId, {
                  id: resultId,
                  entryId: entry.sys.id,
                  entryTitle,
                  entryUrl,
                  contentTypeId: contentType.id,
                  contentTypeName: contentType.name,
                  fieldId: extractedUrl.fieldId,
                  fieldName: extractedUrl.fieldName,
                  locale: extractedUrl.locale,
                  url: extractedUrl.url,
                  status: 'unchecked',
                  reason: 'Needs current domain',
                });
                continue;
              }

              try {
                const resolvedUrl = new URL(
                  extractedUrl.url,
                  baseUrl.startsWith('http') ? baseUrl : `https://${baseUrl}`
                ).href;

                checksToQueue.push({
                  entryId: entry.sys.id,
                  entryTitle,
                  entryUrl,
                  contentTypeId: contentType.id,
                  contentTypeName: contentType.name,
                  extractedUrl,
                  resolvedUrl,
                  urlToCheck: resolvedUrl,
                });

                resultMap.set(resultId, {
                  id: resultId,
                  entryId: entry.sys.id,
                  entryTitle,
                  entryUrl,
                  contentTypeId: contentType.id,
                  contentTypeName: contentType.name,
                  fieldId: extractedUrl.fieldId,
                  fieldName: extractedUrl.fieldName,
                  locale: extractedUrl.locale,
                  url: extractedUrl.url,
                  resolvedUrl,
                  status: 'unchecked',
                });
              } catch {
                resultMap.set(resultId, {
                  id: resultId,
                  entryId: entry.sys.id,
                  entryTitle,
                  entryUrl,
                  contentTypeId: contentType.id,
                  contentTypeName: contentType.name,
                  fieldId: extractedUrl.fieldId,
                  fieldName: extractedUrl.fieldName,
                  locale: extractedUrl.locale,
                  url: extractedUrl.url,
                  status: 'unchecked',
                  reason: 'Invalid relative link',
                });
              }

              continue;
            }

            checksToQueue.push({
              entryId: entry.sys.id,
              entryTitle,
              entryUrl,
              contentTypeId: contentType.id,
              contentTypeName: contentType.name,
              extractedUrl,
              urlToCheck: extractedUrl.url,
            });

            resultMap.set(resultId, {
              id: resultId,
              entryId: entry.sys.id,
              entryTitle,
              entryUrl,
              contentTypeId: contentType.id,
              contentTypeName: contentType.name,
              fieldId: extractedUrl.fieldId,
              fieldName: extractedUrl.fieldName,
              locale: extractedUrl.locale,
              url: extractedUrl.url,
              status: 'unchecked',
            });
          }
        }

        const isLastBatch = !response.items || response.items.length < ENTRY_FETCH_LIMIT;
        const now = Date.now();
        const shouldFlush =
          !hasLoadedFirstBatch ||
          isLastBatch ||
          now - findLinksFlushRef.current >= RESULTS_FLUSH_INTERVAL_MS;

        if (!hasLoadedFirstBatch) {
          setLoading(false);
          hasLoadedFirstBatch = true;
        }

        setScanStats({ entriesScanned, linksFound });
        if (shouldFlush) {
          findLinksFlushRef.current = now;
          setResults(sortResults(Array.from(resultMap.values())));
        }

        if (isLastBatch) {
          break;
        }

        lastSeenId = batchEntries[batchEntries.length - 1].sys.id;
      }

      if (!hasLoadedFirstBatch) {
        setLoading(false);
      }

      setPendingChecks(checksToQueue);
      setHasFoundLinks(true);
    } catch (loadError) {
      console.error('Failed to find links in Link Checker page audit:', loadError);
      setLoading(false);
      setError('The page view could not finish finding links for this space.');
    }
  }, [sdk, baseUrl, installation.selectedContentTypeIds]);

  const runScan = useCallback(async () => {
    if (pendingChecks.length === 0) return;

    const appDefinitionId = sdk.ids.app;

    if (!appDefinitionId) {
      setError('The page view could not determine the current app definition.');
      return;
    }

    let resolvedActionId: string | null = null;
    if (sdk.cma?.appAction?.getMany) {
      try {
        const { items } = await sdk.cma.appAction.getMany({
          organizationId: sdk.ids.organization,
          appDefinitionId,
        });

        const matchingAction = items?.find((action: any) => {
          const functionId = action.function?.sys?.id;
          const actionAppDefinitionId =
            action.sys?.appDefinition?.sys?.id ?? action.sys?.appDefinition?.id;
          return functionId === CHECK_LINK_FUNCTION_ID && actionAppDefinitionId === appDefinitionId;
        });

        if (matchingAction?.sys?.id) {
          resolvedActionId = matchingAction.sys.id;
        }
      } catch {
        // Fall back to the manifest action id below if the lookup request fails.
      }
    }

    resolvedActionId ||= CHECK_LINK_FUNCTION_ID;

    if (!resolvedActionId || !sdk.cma?.appActionCall?.createWithResponse) {
      setError('The page view could not find the configured App Action for link checking.');
      return;
    }

    const actionId = resolvedActionId;
    const resultMap = new Map(results.map((r) => [r.id, r]));
    const requestCache = new Map<string, Promise<CheckLinkResponse>>();

    const runRequest = (urlToCheck: string) => {
      const existing = requestCache.get(urlToCheck);
      if (existing) return existing;

      const request: Promise<CheckLinkResponse> = sdk.cma.appActionCall
        .createWithResponse(
          {
            spaceId: sdk.ids.space,
            environmentId: sdk.ids.environment,
            appDefinitionId,
            appActionId: actionId,
          },
          { parameters: { url: urlToCheck } }
        )
        .then((response) => {
          const body = (response as { response?: { body?: string } })?.response?.body;
          if (!body) return {};
          try {
            return JSON.parse(body) as CheckLinkResponse;
          } catch {
            return { error: 'Invalid response body' };
          }
        })
        .catch((requestError: unknown) => {
          return {
            error: requestError instanceof Error ? requestError.message : 'Request failed',
          };
        });

      requestCache.set(urlToCheck, request);
      return request;
    };

    setScanning(true);
    setProgress({ checked: 0, total: pendingChecks.length });
    setHasStartedScan(true);
    scanFlushRef.current = 0;

    try {
      const queue = [...pendingChecks];
      let checkedCount = 0;

      const workers = Array.from({ length: CHECK_CONCURRENCY }, async () => {
        while (queue.length > 0) {
          const item = queue.shift();
          if (!item) break;

          const resultId = `${item.entryId}-${item.extractedUrl.fieldId}-${item.extractedUrl.locale}-${item.extractedUrl.url}`;
          let nextResult: PageLinkResult;

          if (
            allowedPatterns.length > 0 &&
            !urlMatchesAnyDomainPattern(item.urlToCheck, allowedPatterns)
          ) {
            nextResult = {
              id: resultId,
              entryId: item.entryId,
              entryTitle: item.entryTitle,
              entryUrl: item.entryUrl,
              contentTypeId: item.contentTypeId,
              contentTypeName: item.contentTypeName,
              fieldId: item.extractedUrl.fieldId,
              fieldName: item.extractedUrl.fieldName,
              locale: item.extractedUrl.locale,
              url: item.extractedUrl.url,
              resolvedUrl: item.resolvedUrl,
              status: 'invalid',
              reason: 'Not on allow list',
            };
          } else if (urlMatchesAnyDomainPattern(item.urlToCheck, forbiddenPatterns)) {
            nextResult = {
              id: resultId,
              entryId: item.entryId,
              entryTitle: item.entryTitle,
              entryUrl: item.entryUrl,
              contentTypeId: item.contentTypeId,
              contentTypeName: item.contentTypeName,
              fieldId: item.extractedUrl.fieldId,
              fieldName: item.extractedUrl.fieldName,
              locale: item.extractedUrl.locale,
              url: item.extractedUrl.url,
              resolvedUrl: item.resolvedUrl,
              status: 'invalid',
              reason: 'On deny list',
            };
          } else {
            const response = await runRequest(item.urlToCheck);
            const status = 'status' in response ? response.status : undefined;

            nextResult = {
              id: resultId,
              entryId: item.entryId,
              entryTitle: item.entryTitle,
              entryUrl: item.entryUrl,
              contentTypeId: item.contentTypeId,
              contentTypeName: item.contentTypeName,
              fieldId: item.extractedUrl.fieldId,
              fieldName: item.extractedUrl.fieldName,
              locale: item.extractedUrl.locale,
              url: item.extractedUrl.url,
              resolvedUrl: item.resolvedUrl,
              status: toLinkStatus(response),
              statusCode: status,
              reason: response.challenged ? 'Bot protection' : response.error,
            };
          }

          resultMap.set(resultId, nextResult);
          checkedCount += 1;
          setProgress({ checked: checkedCount, total: pendingChecks.length });

          const now = Date.now();
          const isLastCheck = checkedCount === pendingChecks.length;
          if (isLastCheck || now - scanFlushRef.current >= RESULTS_FLUSH_INTERVAL_MS) {
            scanFlushRef.current = now;
            setResults(sortResults(Array.from(resultMap.values())));
          }
        }
      });

      await Promise.all(workers);
      setResults(sortResults(Array.from(resultMap.values())));
      setScanning(false);
      setProgress(null);
    } catch (scanError) {
      console.error('Failed to run Link Checker scan:', scanError);
      setScanning(false);
      setProgress(null);
      setError('The page view could not finish scanning links for this space.');
    }
  }, [sdk, pendingChecks, results, allowedPatterns, forbiddenPatterns]);

  const contentTypeOptions = useMemo(() => {
    return configuredContentTypes;
  }, [configuredContentTypes]);

  useEffect(() => {
    if (contentTypeFilter === 'all') return;
    if (!contentTypeOptions.some((option) => option.id === contentTypeFilter)) {
      setContentTypeFilter('all');
    }
  }, [contentTypeFilter, contentTypeOptions]);

  const filteredResults = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return results.filter((result) => {
      if (statusFilter !== 'all' && result.status !== statusFilter) return false;
      if (contentTypeFilter !== 'all' && result.contentTypeId !== contentTypeFilter) return false;

      if (!normalizedQuery) return true;

      const haystack = [
        result.url,
        result.entryTitle,
        result.contentTypeName,
        result.fieldName,
        result.locale,
        result.reason || '',
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [contentTypeFilter, query, results, statusFilter]);

  const counts = useMemo(() => {
    return results.reduce(
      (acc, result) => {
        acc[result.status] += 1;
        return acc;
      },
      { valid: 0, invalid: 0, unverified: 0, unchecked: 0, checking: 0 }
    );
  }, [results]);

  const handleFindLinks = async () => {
    setRefreshing(true);
    await findLinks();
    setRefreshing(false);
  };

  const handleRunScan = async () => {
    await runScan();
  };

  const tableScrollRef = useRef<HTMLDivElement>(null);
  const resultsTableRef = useRef<HTMLTableElement>(null);
  const [selectedRowRange, setSelectedRowRange] = useState<SelectedRowRange | null>(null);

  useEffect(() => {
    const handleSelectionChange = () => {
      setSelectedRowRange((previous) => {
        const next = getSelectedRowRange(
          document.getSelection(),
          resultsTableRef.current,
          filteredResults.length,
          previous
        );
        const unchanged = next?.anchor === previous?.anchor && next?.focus === previous?.focus;
        return unchanged ? previous : next;
      });
    };

    handleSelectionChange();
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [filteredResults.length]);

  const rangeExtractor = useCallback(
    (range: VirtualRange) => {
      const indexes = new Set(defaultRangeExtractor(range));
      if (selectedRowRange) {
        const start = Math.min(selectedRowRange.anchor, selectedRowRange.focus);
        const end = Math.min(
          Math.max(selectedRowRange.anchor, selectedRowRange.focus),
          range.count - 1
        );
        for (let index = start; index <= end; index += 1) indexes.add(index);
      }
      return [...indexes].sort((left, right) => left - right);
    },
    [selectedRowRange]
  );

  const rowVirtualizer = useVirtualizer({
    count: filteredResults.length,
    getScrollElement: () => tableScrollRef.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    overscan: 10,
    rangeExtractor,
  });
  const virtualRows = rowVirtualizer.getVirtualItems();
  const topSpacerHeight = virtualRows[0]?.start ?? 0;
  const bottomSpacerHeight =
    rowVirtualizer.getTotalSize() - (virtualRows[virtualRows.length - 1]?.end ?? 0);

  return (
    <Flex justifyContent="center" paddingLeft="spacingL" paddingRight="spacingL">
      <Box
        style={{ width: '100%', maxWidth: '1280px' }}
        paddingTop="spacingL"
        paddingBottom="spacing2Xl">
        <Flex
          alignItems="flex-start"
          justifyContent="space-between"
          gap="spacingL"
          marginBottom="spacingL">
          <Box>
            <Heading>Link Checker</Heading>
            <Paragraph marginTop="spacingXs" marginBottom="none">
              Find links across the space, then optionally scan them for broken URLs.
            </Paragraph>
          </Box>
          <Flex gap="spacingS" flexShrink={0}>
            <Button
              variant="secondary"
              onClick={handleFindLinks}
              isLoading={refreshing || loading}
              isDisabled={!hasAssignedContentTypes}>
              {hasFoundLinks ? 'Refresh links' : 'Find links'}
            </Button>
            <Button
              variant="primary"
              onClick={handleRunScan}
              isLoading={scanning}
              isDisabled={
                !hasFoundLinks || pendingChecks.length === 0 || scanning || hasStartedScan
              }>
              Run scan
            </Button>
          </Flex>
        </Flex>

        {!baseUrl && (
          <Note variant="warning" title="Current domain not configured">
            Relative links will appear as unchecked until you set <strong>Current domain</strong> in
            the app configuration.
          </Note>
        )}

        {error && (
          <Box marginTop="spacingL">
            <Note variant="negative" title="Could not load the link audit">
              {error}
            </Note>
          </Box>
        )}

        {!error && scanNotice && (
          <Box marginTop="spacingL">
            <Note variant="neutral" title="Nothing to scan">
              {scanNotice}
            </Note>
          </Box>
        )}

        <>
          {!hasFoundLinks && !loading && (
            <Box marginTop="spacingL" marginBottom="spacingL">
              {hasAssignedContentTypes ? (
                <Note variant="primary" title="Find links when you are ready">
                  Extract links from the content types assigned to Link Checker. You can browse the
                  results or run a full scan to check each link's status.
                </Note>
              ) : (
                <Note variant="warning" title="Assign content types first">
                  The page audit only scans content types selected in the app configuration. Assign
                  at least one content type there, then come back here to find links.
                </Note>
              )}
            </Box>
          )}

          {loading && results.length === 0 && (
            <Box marginTop="spacingL" marginBottom="spacingL">
              <Note variant="primary" title="Finding links">
                Loading entries and extracting links. The table will appear as soon as the first
                batch is ready.
              </Note>
            </Box>
          )}
          <Flex gap="spacingS" flexWrap="wrap" marginTop="spacingL" marginBottom="spacingL">
            {counts.checking > 0 && <Badge variant="primary">{counts.checking} checking</Badge>}
            {counts.unchecked > 0 && <Badge variant="warning">{counts.unchecked} unchecked</Badge>}
            <Badge variant="negative">{counts.invalid} invalid</Badge>
            {counts.unverified > 0 && (
              <Badge variant="warning">{counts.unverified} unverified</Badge>
            )}
            <Badge variant="positive">{counts.valid} valid</Badge>
            <Badge variant="secondary">{results.length} total</Badge>
          </Flex>

          {scanning && progress && (
            <Box marginBottom="spacingL">
              <Note variant="primary" title="Link scan in progress">
                Scanned {scanStats.entriesScanned} entries and found {scanStats.linksFound} links so
                far. Checked {progress.checked} of {progress.total} links. Results are updating as
                they come in.
              </Note>
            </Box>
          )}

          <Flex gap="spacingS" flexWrap="wrap" marginBottom="spacingL" alignItems="flex-end">
            <Box style={{ minWidth: '260px', flex: '1 1 320px' }}>
              <TextInput
                name="link-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by URL, entry, content type, field, or reason"
              />
            </Box>
            <Box style={{ minWidth: '180px' }}>
              <Select
                name="status-filter"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as 'all' | LinkStatus)}>
                <Option value="all">All statuses</Option>
                <Option value="unchecked">Unchecked</Option>
                <Option value="checking">Checking</Option>
                <Option value="invalid">Invalid</Option>
                <Option value="unverified">Unverified</Option>
                <Option value="valid">Valid</Option>
              </Select>
            </Box>
            <Box style={{ minWidth: '220px' }}>
              <Select
                name="content-type-filter"
                value={contentTypeFilter}
                onChange={(event) => setContentTypeFilter(event.target.value)}
                isDisabled={!hasAssignedContentTypes}>
                <Option value="all">All content types</Option>
                {contentTypeOptions.map((option) => (
                  <Option key={option.id} value={option.id}>
                    {option.name}
                  </Option>
                ))}
              </Select>
            </Box>
          </Flex>

          {filteredResults.length === 0 ? (
            <Note variant="neutral">
              {!hasFoundLinks && !loading
                ? 'Click "Find links" to extract links from your content.'
                : !hasAssignedContentTypes
                ? 'No content types are assigned to Link Checker in the app configuration.'
                : loading
                ? `Finding links. ${scanStats.entriesScanned} entries scanned so far.`
                : 'No links match the current filters.'}
            </Note>
          ) : (
            <Box
              ref={tableScrollRef}
              style={{ overflow: 'auto', maxHeight: '70vh', overflowAnchor: 'none' }}>
              <Table ref={resultsTableRef}>
                <Table.Head>
                  <Table.Row>
                    <Table.Cell style={{ minWidth: '132px' }}>Status</Table.Cell>
                    <Table.Cell style={{ minWidth: '280px' }}>Link</Table.Cell>
                    <Table.Cell style={{ minWidth: '180px' }}>Content type</Table.Cell>
                    <Table.Cell style={{ minWidth: '240px' }}>Entry</Table.Cell>
                    <Table.Cell style={{ minWidth: '170px' }}>Field</Table.Cell>
                    <Table.Cell style={{ minWidth: '120px' }}>Locale</Table.Cell>
                  </Table.Row>
                </Table.Head>
                <Table.Body>
                  {topSpacerHeight > 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        style={{ height: `${topSpacerHeight}px`, padding: 0, border: 'none' }}
                      />
                    </tr>
                  )}
                  {virtualRows.flatMap((virtualRow, position) => {
                    const result = filteredResults[virtualRow.index];
                    if (!result) return [];

                    const gapHeight =
                      position > 0 ? virtualRow.start - virtualRows[position - 1].end : 0;

                    return [
                      gapHeight > 0 && (
                        <tr key={`gap-${result.id}`}>
                          <td
                            colSpan={6}
                            style={{ height: `${gapHeight}px`, padding: 0, border: 'none' }}
                          />
                        </tr>
                      ),
                      <Table.Row
                        key={result.id}
                        ref={rowVirtualizer.measureElement}
                        data-index={virtualRow.index}>
                        <Table.Cell
                          style={{ minWidth: '132px', maxWidth: '133px', overflowX: 'scroll' }}>
                          <StatusBadge result={result} />
                        </Table.Cell>
                        <Table.Cell style={{ minWidth: '280px' }}>
                          <Flex flexDirection="column" alignItems="flex-start">
                            <TextLink
                              href={result.resolvedUrl ?? result.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                              {result.url}
                            </TextLink>
                            {result.resolvedUrl && result.resolvedUrl !== result.url && (
                              <Text fontSize="fontSizeS" fontColor="gray600">
                                Resolves to {result.resolvedUrl}
                              </Text>
                            )}
                          </Flex>
                        </Table.Cell>
                        <Table.Cell style={{ minWidth: '180px' }}>
                          {result.contentTypeName}
                        </Table.Cell>
                        <Table.Cell style={{ minWidth: '240px' }}>
                          <TextLink
                            href={result.entryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            icon={<ExternalLinkIcon />}
                            alignIcon="end">
                            {result.entryTitle}
                          </TextLink>
                        </Table.Cell>
                        <Table.Cell style={{ minWidth: '170px' }}>{result.fieldName}</Table.Cell>
                        <Table.Cell style={{ minWidth: '120px', whiteSpace: 'nowrap' }}>
                          {result.locale}
                        </Table.Cell>
                      </Table.Row>,
                    ];
                  })}
                  {bottomSpacerHeight > 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        style={{ height: `${bottomSpacerHeight}px`, padding: 0, border: 'none' }}
                      />
                    </tr>
                  )}
                </Table.Body>
              </Table>
            </Box>
          )}
        </>
      </Box>
    </Flex>
  );
}
