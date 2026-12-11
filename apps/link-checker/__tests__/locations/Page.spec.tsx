import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { mockSdk } from '../mocks';
import Page from '@/components/locations/Page';

const triggerVisibilityChange = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

vi.mock('@contentful/react-apps-toolkit', () => ({
  useSDK: () => mockSdk,
}));

const virtualizerMock = vi.hoisted(() => ({
  measureElement: vi.fn(),
  visibleRange: null as { startIndex: number; endIndex: number } | null,
}));

// jsdom has no layout, so render every row unless a test sets a visible window.
vi.mock('@tanstack/react-virtual', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-virtual')>();
  return {
    ...actual,
    useVirtualizer: ({
      count,
      rangeExtractor = actual.defaultRangeExtractor,
    }: {
      count: number;
      rangeExtractor?: typeof actual.defaultRangeExtractor;
    }) => ({
      measureElement: virtualizerMock.measureElement,
      getVirtualItems: () => {
        if (count === 0) return [];
        const { startIndex, endIndex } = virtualizerMock.visibleRange ?? {
          startIndex: 0,
          endIndex: count - 1,
        };
        return rangeExtractor({ startIndex, endIndex, overscan: 0, count }).map((index) => ({
          index,
          start: index * 64,
          size: 64,
          end: (index + 1) * 64,
        }));
      },
      getTotalSize: () => count * 64,
    }),
  };
});

describe('Page component', () => {
  beforeEach(() => {
    mockSdk.parameters.installation = {
      selectedContentTypeIds: ['article'],
    };
    mockSdk.app.getCurrentState.mockResolvedValue({
      EditorInterface: {
        article: { sidebar: { position: 1 } },
      },
    });
    mockSdk.cma = {
      contentType: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: { id: 'article' },
              name: 'Article',
              displayField: 'title',
              fields: [
                { id: 'title', name: 'Title', type: 'Symbol' },
                { id: 'body', name: 'Body', type: 'Text' },
              ],
            },
          ],
        }),
      },
      entry: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: {
                id: 'entry-1',
                contentType: { sys: { id: 'article' } },
              },
              fields: {
                title: { 'en-US': 'Release Notes' },
                body: { 'en-US': 'Visit https://example.invalid/not-found' },
              },
            },
          ],
        }),
      },
      appAction: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: {
                id: 'check-link-action',
                appDefinition: { sys: { id: mockSdk.ids.app } },
              },
              function: { sys: { id: 'checkLink' } },
            },
          ],
        }),
      },
      appActionCall: {
        createWithResponse: vi.fn().mockResolvedValue({
          response: { body: JSON.stringify({ status: 404 }) },
        }),
      },
    };
  });

  it('renders scanned links in the page table', async () => {
    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    await screen.findByText('https://example.invalid/not-found');

    fireEvent.click(screen.getByRole('button', { name: 'Run scan' }));

    await screen.findByText('https://example.invalid/not-found');
  });

  it('disables scroll anchoring on the virtualized results container', async () => {
    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    const link = await screen.findByText('https://example.invalid/not-found');

    expect(link.closest('table')?.parentElement?.style.overflowAnchor).toBe('none');
  });

  it('measures each rendered row so wrapped rows keep their real height', async () => {
    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    const row = (await screen.findByText('https://example.invalid/not-found')).closest('tr');

    expect(row).toHaveAttribute('data-index', '0');
    expect(virtualizerMock.measureElement).toHaveBeenCalledWith(row);
  });

  describe('drag selection across virtualized rows', () => {
    const urls = ['a', 'b', 'c', 'd'].map((suffix) => `https://example.invalid/${suffix}`);

    const renderFourResultsShowingFirstRow = async () => {
      mockSdk.cma.entry.getMany = vi.fn().mockResolvedValue({
        items: urls.map((url, index) => ({
          sys: { id: `entry-${index}`, contentType: { sys: { id: 'article' } } },
          fields: { title: { 'en-US': `Entry ${index}` }, body: { 'en-US': url } },
        })),
      });
      virtualizerMock.visibleRange = { startIndex: 0, endIndex: 0 };

      const view = render(<Page />);
      fireEvent.click(screen.getByRole('button', { name: 'Find links' }));
      await screen.findByText(urls[0]);
      return view;
    };

    const scrollTo = (rerender: (ui: React.ReactElement) => void, index: number) => {
      virtualizerMock.visibleRange = { startIndex: index, endIndex: index };
      rerender(<Page />);
    };

    const selectText = (anchor: Node, focus: Node) => {
      const selection = window.getSelection()!;
      selection.setBaseAndExtent(anchor, 0, focus, focus.textContent?.length ?? 0);
      fireEvent(document, new Event('selectionchange'));
    };

    const textNodeOf = (url: string) => screen.getByText(url).firstChild!;

    afterEach(() => {
      virtualizerMock.visibleRange = null;
      window.getSelection()?.removeAllRanges();
    });

    it('keeps the row where a selection started rendered after it scrolls out of view', async () => {
      const { rerender } = await renderFourResultsShowingFirstRow();
      const anchorRow = screen.getByText(urls[0]).closest('tr');

      selectText(textNodeOf(urls[0]), textNodeOf(urls[0]));
      scrollTo(rerender, 3);

      expect(screen.getByText(urls[0]).closest('tr')).toBe(anchorRow);
      expect(screen.getByText(urls[3])).toBeInTheDocument();
      expect(screen.queryByText(urls[1])).not.toBeInTheDocument();
    });

    it('renders every row between the selection start and end', async () => {
      const { rerender } = await renderFourResultsShowingFirstRow();
      selectText(textNodeOf(urls[0]), textNodeOf(urls[0]));
      scrollTo(rerender, 3);

      selectText(textNodeOf(urls[0]), textNodeOf(urls[3]));

      urls.forEach((url) => expect(screen.getByText(url)).toBeInTheDocument());
      expect(window.getSelection()?.toString()).toContain(urls[1]);
    });

    it('returns to normal windowing once the selection is cleared', async () => {
      const { rerender } = await renderFourResultsShowingFirstRow();
      selectText(textNodeOf(urls[0]), textNodeOf(urls[0]));

      window.getSelection()?.removeAllRanges();
      fireEvent(document, new Event('selectionchange'));
      scrollTo(rerender, 3);

      expect(screen.queryByText(urls[0])).not.toBeInTheDocument();
    });

    it('renders every row while the whole page is selected', async () => {
      await renderFourResultsShowingFirstRow();

      window.getSelection()?.selectAllChildren(document.body);
      fireEvent(document, new Event('selectionchange'));

      urls.forEach((url) => expect(screen.getByText(url)).toBeInTheDocument());
      urls.forEach((url) => expect(window.getSelection()?.toString()).toContain(url));
    });

    it('goes back to windowing once a select-all is cleared', async () => {
      await renderFourResultsShowingFirstRow();
      window.getSelection()?.selectAllChildren(document.body);
      fireEvent(document, new Event('selectionchange'));

      window.getSelection()?.removeAllRanges();
      fireEvent(document, new Event('selectionchange'));

      expect(screen.getByText(urls[0])).toBeInTheDocument();
      expect(screen.queryByText(urls[3])).not.toBeInTheDocument();
    });

    it('ignores selections outside the results table', async () => {
      const { rerender } = await renderFourResultsShowingFirstRow();
      const heading = screen.getByRole('heading', { level: 1 }).firstChild!;

      selectText(heading, heading);
      scrollTo(rerender, 3);

      expect(screen.queryByText(urls[0])).not.toBeInTheDocument();
    });
  });

  it('does not implicitly allow the current domain when the allow list is configured', async () => {
    mockSdk.parameters.installation = {
      selectedContentTypeIds: ['article'],
      baseUrl: 'https://contentful.com',
      allowedUrlPatterns: 'ally.com',
    };
    mockSdk.cma = {
      contentType: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: { id: 'article' },
              name: 'Article',
              displayField: 'title',
              fields: [
                { id: 'title', name: 'Title', type: 'Symbol' },
                { id: 'body', name: 'Body', type: 'Text' },
              ],
            },
          ],
        }),
      },
      entry: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: {
                id: 'entry-1',
                contentType: { sys: { id: 'article' } },
              },
              fields: {
                title: { 'en-US': 'Release Notes' },
                body: { 'en-US': 'Visit /help' },
              },
            },
          ],
        }),
      },
      appAction: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: {
                id: 'check-link-action',
                appDefinition: { sys: { id: mockSdk.ids.app } },
              },
              function: { sys: { id: 'checkLink' } },
            },
          ],
        }),
      },
      appActionCall: {
        createWithResponse: vi.fn(),
      },
    };

    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    await screen.findByText('/help');

    fireEvent.click(screen.getByRole('button', { name: 'Run scan' }));

    await screen.findByText(/not on allow list/i);
    expect(screen.getByText(/resolves to https:\/\/contentful.com\/help/i)).toBeInTheDocument();
    expect(mockSdk.cma.appActionCall.createWithResponse).not.toHaveBeenCalled();
  });

  it('does not scan every entry when assigned content types have no supported fields', async () => {
    const getMany = vi.fn().mockResolvedValue({
      items: [
        {
          sys: { id: 'article' },
          name: 'Article',
          displayField: 'title',
          fields: [{ id: 'heroImage', name: 'Hero image', type: 'Link' }],
        },
      ],
    });
    const getEntries = vi.fn();

    mockSdk.cma = {
      contentType: {
        getMany,
      },
      entry: {
        getMany: getEntries,
      },
      appAction: {
        getMany: vi.fn(),
      },
      appActionCall: {
        createWithResponse: vi.fn(),
      },
    };

    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    await screen.findByText(
      /do not contain any supported Symbol, Text, Rich Text, or matching list fields/i
    );
    expect(getEntries).not.toHaveBeenCalled();
  });

  it('does not allow spoofed hostnames that only contain the pattern', async () => {
    const createWithResponse = vi.fn();

    mockSdk.parameters.installation = {
      selectedContentTypeIds: ['article'],
      allowedUrlPatterns: 'contentful.com',
    };
    mockSdk.cma = {
      contentType: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: { id: 'article' },
              name: 'Article',
              displayField: 'title',
              fields: [
                { id: 'title', name: 'Title', type: 'Symbol' },
                { id: 'body', name: 'Body', type: 'Text' },
              ],
            },
          ],
        }),
      },
      entry: {
        getMany: vi
          .fn()
          .mockResolvedValueOnce({
            items: [
              {
                sys: {
                  id: 'entry-1',
                  contentType: { sys: { id: 'article' } },
                },
                fields: {
                  title: { 'en-US': 'Release Notes' },
                  body: { 'en-US': 'Visit https://contentful.com.evil.test/path' },
                },
              },
            ],
          })
          .mockResolvedValueOnce({ items: [] }),
      },
      appAction: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: {
                id: 'check-link-action',
                appDefinition: { sys: { id: mockSdk.ids.app } },
              },
              function: { sys: { id: 'checkLink' } },
            },
          ],
        }),
      },
      appActionCall: {
        createWithResponse,
      },
    };

    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    await screen.findByText('https://contentful.com.evil.test/path');

    fireEvent.click(screen.getByRole('button', { name: 'Run scan' }));

    await screen.findByText(/not on allow list/i);
    await waitFor(() => {
      expect(createWithResponse).not.toHaveBeenCalled();
    });
  });

  it('reloads when installation parameters have changed on visibility restored', async () => {
    const reload = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { reload },
      configurable: true,
      writable: true,
    });

    mockSdk.cma.appInstallation = {
      getForOrganization: vi.fn().mockResolvedValue({
        items: [
          {
            sys: {
              space: { sys: { id: mockSdk.ids.space } },
              environment: { sys: { id: mockSdk.ids.environment } },
            },
            parameters: {
              selectedContentTypeIds: ['article'],
              allowedUrlPatterns: 'new-domain.com',
            },
          },
        ],
      }),
    };

    render(<Page />);

    triggerVisibilityChange('hidden');
    triggerVisibilityChange('visible');

    await waitFor(() => {
      expect(reload).toHaveBeenCalled();
    });
  });

  it('does not reload when installation parameters are unchanged on visibility restored', async () => {
    const reload = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { reload },
      configurable: true,
      writable: true,
    });

    mockSdk.parameters.installation = { selectedContentTypeIds: ['article'] };

    mockSdk.cma.appInstallation = {
      getForOrganization: vi.fn().mockResolvedValue({
        items: [
          {
            sys: {
              space: { sys: { id: mockSdk.ids.space } },
              environment: { sys: { id: mockSdk.ids.environment } },
            },
            parameters: { selectedContentTypeIds: ['article'] },
          },
        ],
      }),
    };

    render(<Page />);

    triggerVisibilityChange('hidden');
    triggerVisibilityChange('visible');

    await waitFor(() => {
      expect(mockSdk.cma.appInstallation.getForOrganization).toHaveBeenCalled();
    });
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload when installation parameters match but CMA returns keys in different order', async () => {
    const reload = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { reload },
      configurable: true,
      writable: true,
    });

    mockSdk.parameters.installation = {
      allowedUrlPatterns: 'example.com',
      selectedContentTypeIds: ['article'],
    };

    mockSdk.cma.appInstallation = {
      getForOrganization: vi.fn().mockResolvedValue({
        items: [
          {
            sys: {
              space: { sys: { id: mockSdk.ids.space } },
              environment: { sys: { id: mockSdk.ids.environment } },
            },
            // Same values, different key order — must not trigger spurious reload
            parameters: { selectedContentTypeIds: ['article'], allowedUrlPatterns: 'example.com' },
          },
        ],
      }),
    };

    render(<Page />);

    triggerVisibilityChange('hidden');
    triggerVisibilityChange('visible');

    await waitFor(() => {
      expect(mockSdk.cma.appInstallation.getForOrganization).toHaveBeenCalled();
    });
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload when getForOrganization returns no match for the current space/environment', async () => {
    const reload = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { reload },
      configurable: true,
      writable: true,
    });

    mockSdk.cma.appInstallation = {
      getForOrganization: vi.fn().mockResolvedValue({
        items: [
          {
            sys: {
              space: { sys: { id: 'other-space' } },
              environment: { sys: { id: 'other-env' } },
            },
            parameters: { selectedContentTypeIds: ['article'] },
          },
        ],
      }),
    };

    render(<Page />);

    triggerVisibilityChange('hidden');
    triggerVisibilityChange('visible');

    await waitFor(() => {
      expect(mockSdk.cma.appInstallation.getForOrganization).toHaveBeenCalled();
    });
    expect(reload).not.toHaveBeenCalled();
  });

  it('uses cursor pagination and passes sys.id[gt] on subsequent entry fetches', async () => {
    const batch1 = Array.from({ length: 100 }, (_, i) => ({
      sys: { id: `entry-batch1-${i}`, contentType: { sys: { id: 'article' } } },
      fields: {
        title: { 'en-US': `Entry ${i}` },
        body: { 'en-US': `https://example.com/link-${i}` },
      },
    }));
    const batch2 = [
      {
        sys: { id: 'entry-batch2-0', contentType: { sys: { id: 'article' } } },
        fields: {
          title: { 'en-US': 'Last entry' },
          body: { 'en-US': 'https://example.com/last' },
        },
      },
    ];

    const getMany = vi
      .fn()
      .mockResolvedValueOnce({ items: batch1 })
      .mockResolvedValueOnce({ items: batch2 });

    mockSdk.cma.entry = { getMany };

    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    await screen.findByText('https://example.com/last');

    expect(getMany).toHaveBeenCalledTimes(2);
    expect(getMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        query: expect.objectContaining({
          'sys.id[gt]': 'entry-batch1-99',
        }),
      })
    );
  });

  it('does not drop results from earlier batches when throttling flushes across a large scan', async () => {
    const batchCount = 8;
    const batches = Array.from({ length: batchCount }, (_, batchIndex) =>
      Array.from({ length: 100 }, (_, i) => ({
        sys: { id: `entry-b${batchIndex}-${i}`, contentType: { sys: { id: 'article' } } },
        fields: {
          title: { 'en-US': `Entry ${batchIndex}-${i}` },
          body: { 'en-US': `https://example.com/link-${batchIndex}-${i}` },
        },
      }))
    );

    const getMany = vi.fn();
    batches.forEach((batch) => getMany.mockResolvedValueOnce({ items: batch }));
    getMany.mockResolvedValueOnce({ items: [] });

    mockSdk.cma.entry = { getMany };

    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    await screen.findByText(
      `https://example.com/link-${batchCount - 1}-99`,
      {},
      { timeout: 15000 }
    );
    await screen.findByText('https://example.com/link-0-0', {}, { timeout: 15000 });

    expect(screen.getByText(`${batchCount * 100} total`)).toBeInTheDocument();
  }, 20000);

  it('reflects every checked link once a large scan finishes, even with throttled updates', async () => {
    const linkCount = 60;
    const entries = Array.from({ length: linkCount }, (_, i) => ({
      sys: { id: `entry-${i}`, contentType: { sys: { id: 'article' } } },
      fields: {
        title: { 'en-US': `Entry ${i}` },
        body: { 'en-US': `https://example.com/link-${i}` },
      },
    }));

    mockSdk.cma.entry = {
      getMany: vi
        .fn()
        .mockResolvedValueOnce({ items: entries })
        .mockResolvedValueOnce({ items: [] }),
    };
    mockSdk.cma.appActionCall = {
      createWithResponse: vi.fn().mockResolvedValue({
        response: { body: JSON.stringify({ status: 200 }) },
      }),
    };

    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));
    await screen.findByText(`https://example.com/link-${linkCount - 1}`, {}, { timeout: 15000 });

    fireEvent.click(screen.getByRole('button', { name: 'Run scan' }));

    await waitFor(
      () => {
        expect(screen.getByText(`${linkCount} valid`)).toBeInTheDocument();
      },
      { timeout: 15000 }
    );
    expect(screen.queryByText(/\d+ unchecked/)).not.toBeInTheDocument();
  }, 20000);

  it('checks www URLs as absolute https URLs instead of resolving them against the current domain', async () => {
    const createWithResponse = vi.fn().mockResolvedValue({
      response: { body: JSON.stringify({ status: 200 }) },
    });

    mockSdk.parameters.installation = {
      selectedContentTypeIds: ['article'],
      baseUrl: 'https://contentful.com',
    };
    mockSdk.cma = {
      contentType: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: { id: 'article' },
              name: 'Article',
              displayField: 'title',
              fields: [
                { id: 'title', name: 'Title', type: 'Symbol' },
                { id: 'body', name: 'Body', type: 'Text' },
              ],
            },
          ],
        }),
      },
      entry: {
        getMany: vi
          .fn()
          .mockResolvedValueOnce({
            items: [
              {
                sys: {
                  id: 'entry-1',
                  contentType: { sys: { id: 'article' } },
                },
                fields: {
                  title: { 'en-US': 'Release Notes' },
                  body: { 'en-US': 'Visit www.example.com/help' },
                },
              },
            ],
          })
          .mockResolvedValueOnce({ items: [] }),
      },
      appAction: {
        getMany: vi.fn().mockResolvedValue({
          items: [
            {
              sys: {
                id: 'check-link-action',
                appDefinition: { sys: { id: mockSdk.ids.app } },
              },
              function: { sys: { id: 'checkLink' } },
            },
          ],
        }),
      },
      appActionCall: {
        createWithResponse,
      },
    };

    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: 'Find links' }));

    await screen.findByRole('link', { name: 'https://www.example.com/help' });

    fireEvent.click(screen.getByRole('button', { name: 'Run scan' }));

    expect(screen.getByRole('link', { name: 'https://www.example.com/help' })).toHaveAttribute(
      'href',
      'https://www.example.com/help'
    );
    await waitFor(() => {
      expect(createWithResponse).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          parameters: { url: 'https://www.example.com/help' },
        })
      );
    });
  });
});
