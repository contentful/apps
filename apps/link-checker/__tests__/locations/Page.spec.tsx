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
  renderLimit: Infinity,
  measureElement: vi.fn(),
}));

// jsdom has no layout, so render every row instead of windowing by scroll position.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    measureElement: virtualizerMock.measureElement,
    getVirtualItems: () =>
      Array.from({ length: Math.min(count, virtualizerMock.renderLimit) }, (_, index) => ({
        index,
        start: index * 64,
        size: 64,
        end: (index + 1) * 64,
      })),
    getTotalSize: () => count * 64,
  }),
}));

describe('Page component', () => {
  afterEach(() => {
    virtualizerMock.renderLimit = Infinity;
    virtualizerMock.measureElement.mockClear();
    window.getSelection()?.removeAllRanges();
  });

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

  describe('copying the results table', () => {
    const renderTwoResultsWithOneRowInDom = async () => {
      mockSdk.cma.entry.getMany = vi.fn().mockResolvedValue({
        items: ['a', 'b'].map((suffix) => ({
          sys: { id: `entry-${suffix}`, contentType: { sys: { id: 'article' } } },
          fields: {
            title: { 'en-US': `Entry ${suffix.toUpperCase()}` },
            body: { 'en-US': `https://example.invalid/${suffix}` },
          },
        })),
      });
      virtualizerMock.renderLimit = 1;

      render(<Page />);
      fireEvent.click(screen.getByRole('button', { name: 'Find links' }));
      await screen.findByText('2 total');
      expect(screen.queryByText('https://example.invalid/b')).not.toBeInTheDocument();
    };

    const copy = () => {
      const setData = vi.fn();
      const notCanceled = fireEvent.copy(document, { clipboardData: { setData } });
      return { setData, notCanceled };
    };

    it('copies every filtered result as tab-separated rows when the whole table is selected', async () => {
      await renderTwoResultsWithOneRowInDom();
      window.getSelection()?.selectAllChildren(document.body);

      const { setData, notCanceled } = copy();

      expect(notCanceled).toBe(false);
      expect(setData).toHaveBeenCalledWith(
        'text/plain',
        [
          'Status\tLink\tContent type\tEntry\tField\tLocale',
          'Not scanned\thttps://example.invalid/a\tArticle\tEntry A\tBody\ten-US',
          'Not scanned\thttps://example.invalid/b\tArticle\tEntry B\tBody\ten-US',
        ].join('\n')
      );
    });

    it('copies only the filtered results', async () => {
      await renderTwoResultsWithOneRowInDom();
      fireEvent.change(screen.getByPlaceholderText(/search/i), {
        target: { value: 'example.invalid/a' },
      });
      window.getSelection()?.selectAllChildren(document.body);

      const { setData } = copy();

      expect(setData.mock.calls[0][1]).toContain('https://example.invalid/a');
      expect(setData.mock.calls[0][1]).not.toContain('https://example.invalid/b');
    });

    it('leaves a partial selection inside the table to the browser', async () => {
      await renderTwoResultsWithOneRowInDom();
      window.getSelection()?.selectAllChildren(screen.getByText('https://example.invalid/a'));

      const { setData, notCanceled } = copy();

      expect(notCanceled).toBe(true);
      expect(setData).not.toHaveBeenCalled();
    });

    it('leaves a selection outside the table to the browser', async () => {
      await renderTwoResultsWithOneRowInDom();
      window.getSelection()?.selectAllChildren(screen.getByText('2 total'));

      const { setData, notCanceled } = copy();

      expect(notCanceled).toBe(true);
      expect(setData).not.toHaveBeenCalled();
    });

    it('leaves an empty selection to the browser', async () => {
      await renderTwoResultsWithOneRowInDom();

      const { setData, notCanceled } = copy();

      expect(notCanceled).toBe(true);
      expect(setData).not.toHaveBeenCalled();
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
