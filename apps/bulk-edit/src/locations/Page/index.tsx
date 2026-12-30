import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Flex,
  Heading,
  Notification,
  Skeleton,
  Spinner,
  Table,
  Text,
} from '@contentful/f36-components';
import { useSDK } from '@contentful/react-apps-toolkit';
import { ContentTypeProps, EntryProps } from 'contentful-management';
import { ContentTypeField, FieldFilterValue, FilterOption } from './types';
import { styles } from './styles';
import { ContentTypeSidebar } from './components/ContentTypeSidebar';
import { SORT_OPTIONS } from './components/SortMenu';
import { EntryTable } from './components/EntryTable';
import { BulkEditModal } from './components/BulkEditModal';
import { UndoBulkEditModal } from './components/UndoBulkEditModal';
import { SearchBar } from './components/SearchBar';
import {
  fetchEntriesWithBatching,
  filterEntriesByNumericSearch,
  getEntryFieldValue,
  getStatusFromEntry,
  getEntryTitle,
  isEntryLinkValue,
  isNumericSearch,
  mapContentTypePropsToFields,
  processEntriesInBatches,
  STATUSES,
  updateEntryFieldLocalized,
} from './utils/entryUtils';
import { successNotification } from './utils/successNotification';
import {
  API_LIMITS,
  BATCH_FETCHING,
  BATCH_PROCESSING,
  CHANGED_STATUS,
  PAGE_SIZE_OPTIONS,
  PUBLISHED_STATUS,
} from './utils/constants';
import { ErrorNote } from './components/ErrorNote';
import { EmptyEntryBanner } from './components/EmptyEntryBanner';
import { buildQuery, fieldFilterValuesToQuery } from './utils/contentfulQueryUtils';
import { FieldVisibiltyMenu } from './components/FieldVisibiltyMenu';

const getFieldsMapped = (fields: ContentTypeField[]) => {
  return fields.map((field) => ({
    label: field.locale ? `(${field.locale}) ${field.name}` : field.name,
    value: field.uniqueId,
  }));
};

const statusOptions: FilterOption[] = STATUSES.map((status) => ({
  label: status,
  value: status.toLowerCase(),
}));

const Page = () => {
  const sdk = useSDK();
  const locales = sdk.locales.available;
  const defaultLocale = sdk.locales.default;
  const [contentTypes, setContentTypes] = useState<ContentTypeProps[]>([]);
  const [selectedContentTypeId, setSelectedContentTypeId] = useState<string | undefined>(undefined);
  const [allContentTypesLoading, setAllContentTypesLoading] = useState(true);
  const [contentTypeLoading, setContentTypeLoading] = useState(true);
  const [entries, setEntries] = useState<EntryProps[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(true);
  // Id of the latest entries fetch that actually started. Only that fetch may clear entriesLoading.
  const latestEntriesFetchId = useRef(0);
  const [fields, setFields] = useState<ContentTypeField[]>([]);
  const [activePage, setActivePage] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(PAGE_SIZE_OPTIONS[0] as number);
  const [totalEntries, setTotalEntries] = useState(0);
  const [sortOption, setSortOption] = useState(SORT_OPTIONS[0].value);
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [selectedField, setSelectedField] = useState<ContentTypeField | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [failedUpdates, setFailedUpdates] = useState<EntryProps[]>([]);
  const [lastUpdateBackup, setLastUpdateBackup] = useState<Record<string, EntryProps>>({});
  const [isUndoModalOpen, setIsUndoModalOpen] = useState(false);
  const [undoFirstEntryFieldValue, setUndoFirstEntryFieldValue] = useState('');
  const [totalUpdateCount, setTotalUpdateCount] = useState<number>(0);
  const [editionCount, setEditionCount] = useState<number>(0);
  const [selectedColumns, setSelectedColumns] = useState<FilterOption[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<FilterOption[]>([]);
  const [currentContentType, setCurrentContentType] = useState<ContentTypeProps | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFieldFilterValues, setSearchFieldFilterValues] = useState<FieldFilterValue[]>([]);
  const [searchFieldFilterArgs, setSearchFieldFilterArgs] = useState<string>('');
  const [referenceDisplayValues, setReferenceDisplayValues] = useState<Record<string, string>>({});
  // Used to force a re-render of the table when the selection changes
  const [tableKey, setTableKey] = useState(0);

  const hasActiveFilters = () => {
    const hasSearchQuery = searchQuery.trim() !== '';
    const hasSearchFieldFilterValues = searchFieldFilterValues.length > 0;
    const hasStatusFilter = selectedStatuses.length > 0;
    const hasColumnFilter = selectedColumns.length !== getFieldsMapped(fields).length;
    return hasSearchQuery || hasStatusFilter || hasColumnFilter || hasSearchFieldFilterValues;
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSearchFieldFilterValues([]);
    setSelectedStatuses([]);
    setSelectedColumns(getFieldsMapped(fields));
    setActivePage(0);
  };

  const shouldDisableFilters = (disableIfLoading: boolean = true) => {
    return !selectedContentType || (disableIfLoading ? entriesLoading : false);
  };

  const getAllContentTypes = async (): Promise<ContentTypeProps[]> => {
    const allContentTypes: ContentTypeProps[] = [];
    let skip = 0;
    const limit = API_LIMITS.DEFAULT_PAGINATION_LIMIT;
    let fetched: number;

    do {
      const response = await sdk.cma.contentType.getMany({
        spaceId: sdk.ids.space,
        environmentId: sdk.ids.environment,
        query: { skip, limit },
      });
      const items = response.items as ContentTypeProps[];
      allContentTypes.push(...items);
      fetched = items.length;
      skip += limit;
    } while (fetched === limit);

    return allContentTypes;
  };

  const clearBasicState = () => {
    setEntries([]);
    setFields([]);
    setTotalEntries(0);
  };

  // Used to clear the selection states and force a re-render of the table
  const clearSelectionState = () => {
    setSelectedField(null);
    setSelectedEntryIds([]);
    setTableKey((tableKey) => tableKey + 1);
  };

  const needsClientFiltering = () => {
    const statusLabels = selectedStatuses.map((status) => status.label);
    const requiresStatusFiltering = statusLabels.some((status) =>
      [CHANGED_STATUS, PUBLISHED_STATUS].includes(status)
    );

    return requiresStatusFiltering || isNumericSearch(searchQuery);
  };

  const filterEntriesByStatus = (entries: EntryProps[], statusLabels: string[]): EntryProps[] => {
    if (statusLabels.length === 0) {
      return entries;
    }

    return entries.filter((entry) => statusLabels.includes(getStatusFromEntry(entry)));
  };

  useEffect(() => {
    setSearchFieldFilterArgs(fieldFilterValuesToQuery(searchFieldFilterValues).queryString);
  }, [searchFieldFilterValues]);

  useEffect(() => {
    const fetchReferenceDisplayValues = async () => {
      const referenceIds = new Set<string>();

      for (const entry of entries) {
        for (const field of fields) {
          const fieldValue = entry.fields[field.id]?.[field.locale || defaultLocale];

          if (Array.isArray(fieldValue)) {
            fieldValue
              .filter(isEntryLinkValue)
              .forEach((reference) => referenceIds.add(reference.sys.id));
          } else if (isEntryLinkValue(fieldValue)) {
            referenceIds.add(fieldValue.sys.id);
          }
        }
      }

      if (referenceIds.size === 0) {
        setReferenceDisplayValues({});
        return;
      }

      try {
        const linkedEntries: EntryProps[] = [];
        const ids = Array.from(referenceIds);

        for (let i = 0; i < ids.length; i += API_LIMITS.CORS_QUERY_PARAM_LIMIT) {
          const chunk = ids.slice(i, i + API_LIMITS.CORS_QUERY_PARAM_LIMIT);
          const response = await sdk.cma.entry.getMany({
            spaceId: sdk.ids.space,
            environmentId: sdk.ids.environment,
            query: {
              'sys.id[in]': chunk.join(','),
              limit: chunk.length,
            },
          });

          linkedEntries.push(...((response.items as EntryProps[]) || []));
        }

        const contentTypeMap = new Map(
          contentTypes.map((contentType) => [contentType.sys.id, contentType])
        );
        const displayValueMap = Object.fromEntries(
          linkedEntries.map((linkedEntry) => {
            const linkedContentType = contentTypeMap.get(linkedEntry.sys.contentType.sys.id);
            const displayValue = linkedContentType
              ? getEntryTitle(linkedEntry as any, linkedContentType, defaultLocale)
              : linkedEntry.sys.id;

            return [linkedEntry.sys.id, displayValue];
          })
        );

        setReferenceDisplayValues(displayValueMap);
      } catch {
        setReferenceDisplayValues({});
      }
    };

    void fetchReferenceDisplayValues();
  }, [sdk, entries, fields, contentTypes, defaultLocale]);

  // ------------------------------------------------------------
  // ALL Content Types Fetch
  // ------------------------------------------------------------
  useEffect(() => {
    const fetchContentTypes = async (): Promise<void> => {
      try {
        setAllContentTypesLoading(true);
        const contentTypes = await getAllContentTypes();
        const sortedContentTypes = contentTypes
          .slice()
          .sort((a, b) => a.name.localeCompare(b.name));

        setContentTypes(sortedContentTypes);
        if (sortedContentTypes.length > 0) {
          setSelectedContentTypeId(sortedContentTypes[0].sys.id);
        }
      } catch (e) {
        setContentTypes([]);
        setSelectedContentTypeId(undefined);
      } finally {
        setAllContentTypesLoading(false);
      }
    };
    void fetchContentTypes();
  }, []);

  // ------------------------------------------------------------
  // Content Type Fetch
  // Fetch content type and fields when selectedContentTypeId changes
  // ------------------------------------------------------------
  useEffect(() => {
    const fetchContentTypeAndFields = async (): Promise<void> => {
      if (!selectedContentTypeId) {
        clearBasicState();
        return;
      }

      setContentTypeLoading(true);
      try {
        const ct = await sdk.cma.contentType.get({ contentTypeId: selectedContentTypeId });
        const editorInterface = await sdk.cma.editorInterface.get({
          contentTypeId: ct.sys.id,
        });
        resetFilters();
        clearSelectionState();

        const newFields = mapContentTypePropsToFields(ct, editorInterface, locales);
        setFields(newFields);
        setSelectedColumns(getFieldsMapped(newFields));
        setCurrentContentType(ct);
      } catch (e) {
        resetFilters();
        clearSelectionState();
        clearBasicState();
        setSelectedColumns([]);
        setCurrentContentType(null);
      }

      setContentTypeLoading(false);
    };
    void fetchContentTypeAndFields();
  }, [sdk, selectedContentTypeId]);

  // ------------------------------------------------------------
  // Entries Fetch
  // Fetch entries when pagination, sorting, or content type changes
  // ------------------------------------------------------------
  useEffect(() => {
    // Set when the inputs change again before this fetch finishes. A stale fetch stops requesting
    // pages and never writes its results, so an older, slower fetch (for example the full list of a
    // large content type) cannot overwrite the results of a newer search or page change.
    let cancelled = false;
    const isCancelled = () => cancelled;

    const fetchEntries = async (): Promise<void> => {
      if (fields.length === 0 || !currentContentType) {
        return;
      }
      const fetchId = ++latestEntriesFetchId.current;
      setEntriesLoading(true);
      try {
        const displayField =
          currentContentType.fields.find((field) => field.id === currentContentType.displayField) ??
          null;
        const statusLabels = selectedStatuses.map((status) => status.label);
        const shouldClientFilter = needsClientFiltering();

        const baseQuery = buildQuery(
          sortOption,
          displayField,
          statusLabels,
          currentContentType.sys.id,
          activePage,
          itemsPerPage,
          searchFieldFilterValues,
          searchQuery
        );

        if (shouldClientFilter) {
          baseQuery.skip = 0;
          delete baseQuery.limit;
        }

        const { entries, total } = await fetchEntriesWithBatching(
          sdk,
          baseQuery,
          BATCH_FETCHING.DEFAULT_BATCH_SIZE,
          isCancelled
        );
        if (cancelled) return;

        const statusFilteredEntries = shouldClientFilter
          ? filterEntriesByStatus(entries, statusLabels)
          : entries;
        const fullyFilteredEntries = isNumericSearch(searchQuery)
          ? filterEntriesByNumericSearch(statusFilteredEntries, searchQuery, fields, defaultLocale)
          : statusFilteredEntries;

        if (shouldClientFilter) {
          const startIndex = activePage * itemsPerPage;
          const endIndex = startIndex + itemsPerPage;
          setEntries(fullyFilteredEntries.slice(startIndex, endIndex));
          setTotalEntries(fullyFilteredEntries.length);
        } else {
          setEntries(fullyFilteredEntries);
          setTotalEntries(total);
        }
      } catch (e) {
        if (cancelled) return;
        setEntries([]);
        setTotalEntries(0);
      } finally {
        // A newer fetch owns the loading state, so only the latest fetch that started clears it.
        // That includes a cancelled one when the effect re-ran but returned early (for example when
        // the content type failed to load or has no fields), so the spinner never stays up.
        if (fetchId === latestEntriesFetchId.current) setEntriesLoading(false);
      }
    };
    void fetchEntries();
    return () => {
      cancelled = true;
    };
  }, [
    sdk,
    activePage,
    itemsPerPage,
    sortOption,
    currentContentType,
    selectedStatuses,
    searchQuery,
    searchFieldFilterArgs,
    fields,
  ]);

  const selectedContentType = contentTypes.find((ct) => ct.sys.id === selectedContentTypeId);
  const selectedEntries = entries.filter((entry) => selectedEntryIds.includes(entry.sys.id));

  const processBatchResults = (results: Array<{ success: boolean; entry: EntryProps }>) => {
    const successful = results.filter((r) => r.success).map((r) => r.entry);
    const failed = results.filter((r) => !r.success).map((r) => r.entry);
    return { successful, failed };
  };

  const updateEntriesList = (successful: EntryProps[]) => {
    setEntries((prev) =>
      prev.map((entry) => successful.find((u) => u.sys.id === entry.sys.id) || entry)
    );
  };

  const onSave = async (val: any) => {
    setTotalUpdateCount(0);
    setEditionCount(0);
    setIsSaving(true);
    setFailedUpdates([]);
    val = val === '' ? null : val;

    try {
      if (!selectedField) return;

      setTotalUpdateCount(selectedEntries.length);

      const backups: Record<string, EntryProps> = {};

      // Create update function for batch processing
      const updateEntry = async (latestEntry: EntryProps) => {
        backups[latestEntry.sys.id] = { ...latestEntry };

        try {
          const fieldId = selectedField.id;
          const fieldLocale = selectedField.locale || defaultLocale;
          const updatedFields = updateEntryFieldLocalized(
            latestEntry.fields,
            fieldId,
            val,
            fieldLocale
          );

          const updated = await sdk.cma.entry.update(
            {
              entryId: latestEntry.sys.id,
              spaceId: sdk.ids.space,
              environmentId: sdk.ids.environment,
            },
            { ...latestEntry, fields: updatedFields }
          );

          setEditionCount((editionCount) => editionCount + 1);

          return { success: true, entry: updated };
        } catch {
          return { success: false, entry: latestEntry };
        }
      };

      // Process entries in batches with rate limiting
      const results = await processEntriesInBatches(
        selectedEntries,
        updateEntry,
        BATCH_PROCESSING.DEFAULT_BATCH_SIZE,
        BATCH_PROCESSING.DEFAULT_DELAY_MS
      );

      const { successful, failed } = processBatchResults(results);

      updateEntriesList(successful);
      setFailedUpdates(failed);
      setLastUpdateBackup(backups);

      if (successful.length > 0) {
        const firstUpdatedValue = getEntryFieldValue(
          selectedEntries[0],
          selectedField,
          defaultLocale
        );
        successNotification({
          firstUpdatedValue: firstUpdatedValue,
          value: val,
          count: successful.length,
          field: selectedField,
          onUndo: (formattedFirstValue) => {
            setUndoFirstEntryFieldValue(formattedFirstValue);
            setIsUndoModalOpen(true);
          },
        });
      }

      setIsModalOpen(false);
    } catch (error) {
      if (failedUpdates.length === 0) {
        setFailedUpdates(selectedEntries);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const undoUpdates = async (backupToUse: Record<string, EntryProps>) => {
    setTotalUpdateCount(0);
    setEditionCount(0);

    if (Object.keys(backupToUse).length === 0) return;

    setIsSaving(true);
    setFailedUpdates([]);

    try {
      const entryIds = Object.keys(backupToUse);
      const currentEntries: EntryProps[] = [];

      // Fetch current entries in smaller chunks to avoid request size limits from the entries ids param in the query
      for (let i = 0; i < entryIds.length; i += API_LIMITS.CORS_QUERY_PARAM_LIMIT) {
        const chunk = entryIds.slice(i, i + API_LIMITS.CORS_QUERY_PARAM_LIMIT);
        const { entries } = await fetchEntriesWithBatching(
          sdk,
          { 'sys.id[in]': chunk.join(','), skip: 0, limit: chunk.length },
          BATCH_FETCHING.DEFAULT_BATCH_SIZE
        );
        currentEntries.push(...entries);
      }

      // Create restore function for batch processing
      const restoreEntry = async (currentEntry: EntryProps) => {
        const backupEntry = backupToUse[currentEntry.sys.id];

        try {
          const restoredEntry = await sdk.cma.entry.update(
            {
              spaceId: sdk.ids.space,
              environmentId: sdk.ids.environment,
              entryId: currentEntry.sys.id,
            },
            {
              ...currentEntry,
              fields: backupEntry.fields,
            }
          );

          setEditionCount((editionCount) => editionCount + 1);

          return { success: true, entry: restoredEntry };
        } catch {
          return { success: false, entry: currentEntry };
        }
      };

      // Process entries in batches with rate limiting
      const results = await processEntriesInBatches(
        currentEntries,
        restoreEntry,
        BATCH_PROCESSING.DEFAULT_BATCH_SIZE,
        BATCH_PROCESSING.DEFAULT_DELAY_MS
      );

      const { successful, failed } = processBatchResults(results);

      updateEntriesList(successful);
      setLastUpdateBackup({});
      setFailedUpdates(failed);

      if (successful.length > 0) {
        Notification.success('', { title: 'Undo complete' });
      }
    } catch (error) {
      if (failedUpdates.length === 0) {
        setFailedUpdates(Object.values(backupToUse));
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (allContentTypesLoading) {
    return (
      <Flex alignItems="center" justifyContent="center" style={{ minHeight: '60vh' }}>
        <Spinner />
      </Flex>
    );
  }

  return (
    <Flex style={{ overflow: 'hidden' }}>
      <Box style={styles.mainContent}>
        <Box style={styles.mainContentBody}>
          <Flex style={{ minWidth: 0 }}>
            <ContentTypeSidebar
              contentTypes={contentTypes}
              selectedContentTypeId={selectedContentTypeId}
              onContentTypeSelect={(newCT) => {
                setSelectedContentTypeId(newCT);
              }}
              disabled={entriesLoading}
            />
            <div style={styles.spacer} />
            <Flex style={styles.tableContainer}>
              {contentTypeLoading && (
                <Flex alignItems="center" justifyContent="center" style={styles.loadingContainer}>
                  <Spinner />
                </Flex>
              )}
              {/* Heading */}
              <Heading style={styles.pageHeader}>
                {selectedContentType ? `Bulk edit ${selectedContentType.name}` : 'Bulk Edit App'}
              </Heading>
              {/* Search Section */}
              <SearchBar
                searchQuery={searchQuery}
                onSearchChange={(query, fieldFilterValues) => {
                  setSearchQuery(query);
                  setSearchFieldFilterValues(fieldFilterValues);
                  setSearchFieldFilterArgs(fieldFilterValuesToQuery(fieldFilterValues).queryString);
                  setActivePage(0);
                  clearSelectionState();
                }}
                isDisabled={shouldDisableFilters(false)}
                debounceDelay={300}
                fields={selectedColumns.flatMap(
                  (field) => fields.find((f) => f.uniqueId === field.value) || []
                )}
                fieldFilterValues={searchFieldFilterValues}
                setFieldFilterValues={setSearchFieldFilterValues}
                statusOptions={statusOptions}
                selectedStatuses={selectedStatuses}
                setSelectedStatuses={setSelectedStatuses}
                clearSelectionState={clearSelectionState}
                setActivePage={setActivePage}
                resetFilters={resetFilters}
                hasActiveFilters={hasActiveFilters}
                sortOption={sortOption}
                setSortOption={setSortOption}
              />
              {!entriesLoading && (
                <>
                  <Flex style={styles.editButton}>
                    <Button
                      variant="primary"
                      onClick={() => setIsModalOpen(true)}
                      isDisabled={!selectedField || selectedEntryIds.length === 0}>
                      {selectedEntryIds.length > 1 ? 'Bulk edit' : 'Edit'}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => clearSelectionState()}
                      isDisabled={!selectedField || selectedEntryIds.length === 0}>
                      Clear selection
                    </Button>
                    <Text fontColor="gray600">
                      {selectedEntryIds.length || 'No'} entry field
                      {selectedEntryIds.length === 1 ? '' : 's'} selected
                    </Text>
                    <div style={{ flex: 1 }} />
                    <FieldVisibiltyMenu
                      selectedColumns={selectedColumns}
                      setSelectedColumns={setSelectedColumns}
                      fields={fields}
                      getFieldsMapped={getFieldsMapped}
                    />
                  </Flex>
                </>
              )}
              {entriesLoading ? (
                <Table style={styles.loadingTableBorder}>
                  <Table.Body>
                    <Skeleton.Row rowCount={5} columnCount={5} />
                  </Table.Body>
                </Table>
              ) : (
                <>
                  {entries.length === 0 || !selectedContentType ? (
                    <EmptyEntryBanner
                      hasEntries={entries.length > 0}
                      hasActiveFilters={hasActiveFilters()}
                    />
                  ) : (
                    <>
                      {failedUpdates.length > 0 && (
                        <ErrorNote
                          failedUpdates={failedUpdates}
                          selectedContentType={selectedContentType}
                          defaultLocale={defaultLocale}
                          onClose={() => setFailedUpdates([])}
                        />
                      )}
                      <EntryTable
                        key={tableKey}
                        entries={entries}
                        fields={selectedColumns.flatMap(
                          (field) => fields.find((f) => f.uniqueId === field.value) || []
                        )}
                        contentType={selectedContentType}
                        spaceId={sdk.ids.space}
                        environmentId={sdk.ids.environment}
                        webAppHostname={sdk.hostnames.webapp}
                        defaultLocale={defaultLocale}
                        activePage={activePage}
                        totalEntries={totalEntries}
                        itemsPerPage={itemsPerPage}
                        onPageChange={setActivePage}
                        onItemsPerPageChange={(itemsPerPage) => {
                          setItemsPerPage(itemsPerPage);
                          setActivePage(0);
                        }}
                        pageSizeOptions={PAGE_SIZE_OPTIONS}
                        onSelectionChange={({ selectedEntryIds, selectedFieldId }) => {
                          setSelectedEntryIds(selectedEntryIds);
                          setSelectedField(
                            fields.find((f) => f.uniqueId === selectedFieldId) || null
                          );
                        }}
                        referenceDisplayValues={referenceDisplayValues}
                      />
                    </>
                  )}
                </>
              )}
            </Flex>
          </Flex>
        </Box>
      </Box>

      <BulkEditModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={onSave}
        selectedEntries={selectedEntries}
        selectedField={selectedField}
        locales={sdk.locales}
        isSaving={isSaving}
        totalUpdateCount={totalUpdateCount}
        editionCount={editionCount}
        contentTypes={contentTypes}
      />
      <UndoBulkEditModal
        isOpen={isUndoModalOpen}
        onClose={() => setIsUndoModalOpen(false)}
        onUndo={async () => {
          await undoUpdates(lastUpdateBackup);
          setIsUndoModalOpen(false);
        }}
        firstEntryFieldValue={undoFirstEntryFieldValue}
        isSaving={isSaving}
        entryCount={selectedEntryIds.length}
        editionCount={editionCount}
      />
    </Flex>
  );
};

export default Page;
