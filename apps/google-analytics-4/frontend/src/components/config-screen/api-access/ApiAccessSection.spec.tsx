import { render, screen, waitFor } from '@testing-library/react';
import ApiAccessSection from './ApiAccessSection';
import { mockSdk, mockCma } from '../../../../test/mocks';
import { vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { mockAccountSummary } from '../../../../test/mocks/api/mockData';

vi.mock('@contentful/react-apps-toolkit', () => ({
  useSDK: () => mockSdk,
  useCMA: () => mockCma,
}));

const createWithResponse = vi.fn();
mockCma.appActionCall = { createWithResponse };

const respond = (handlers: Record<string, unknown>) => {
  createWithResponse.mockImplementation(async (ids: { appActionId: string }) => {
    const body = handlers[ids.appActionId];
    if (body instanceof Error) throw body;
    return { response: { body: JSON.stringify(body) } };
  });
};

const renderSection = (isAppInstalled: boolean) => {
  const onAccountsChange = vi.fn();
  render(
    <ApiAccessSection
      isAppInstalled={isAppInstalled}
      parameters={{}}
      onAccountsChange={onAccountsChange}
    />
  );
  return onAccountsChange;
};

describe('ApiAccessSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createWithResponse.mockReset();
  });

  it('does not call any action before the app is installed', () => {
    const onAccountsChange = renderSection(false);

    expect(screen.getByText(/Save to install the app/)).toBeInTheDocument();
    expect(createWithResponse).not.toHaveBeenCalled();
    expect(onAccountsChange).not.toHaveBeenCalled();
  });

  it('reports disconnected while not connected', async () => {
    respond({ checkOauthStatusAction: { connected: false } });
    const onAccountsChange = renderSection(true);

    expect(await screen.findByRole('button', { name: 'Connect with Google' })).toBeInTheDocument();
    await waitFor(() =>
      expect(onAccountsChange).toHaveBeenLastCalledWith({ status: 'disconnected' })
    );
  });

  it('offers a retry instead of a stuck spinner when the status check fails', async () => {
    respond({ checkOauthStatusAction: new Error('network down') });
    renderSection(true);

    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect with Google' })).toBeNull();
  });

  it('loads the account summaries when connected', async () => {
    respond({
      checkOauthStatusAction: { connected: true },
      listAccountSummariesAction: { accountSummaries: [mockAccountSummary] },
    });
    const onAccountsChange = renderSection(true);

    await waitFor(() =>
      expect(onAccountsChange).toHaveBeenLastCalledWith({
        status: 'ready',
        accounts: [
          {
            ...mockAccountSummary,
            propertySummaries: mockAccountSummary.propertySummaries.map(
              ({ parent, ...property }) => property
            ),
          },
        ],
      })
    );
    expect(onAccountsChange).toHaveBeenNthCalledWith(1, { status: 'loading' });
  });

  it('shows the error and reports error when the account summaries fail to load', async () => {
    respond({
      checkOauthStatusAction: { connected: true },
      listAccountSummariesAction: new Error('Google is down'),
    });
    const onAccountsChange = renderSection(true);

    expect(await screen.findByText('Google is down')).toBeInTheDocument();
    expect(onAccountsChange).toHaveBeenLastCalledWith({ status: 'error' });
  });

  describe('disconnecting', () => {
    const renderConnected = async () => {
      respond({
        checkOauthStatusAction: { connected: true },
        listAccountSummariesAction: { accountSummaries: [] },
        disconnectOauthAction: { connected: false },
      });
      renderSection(true);
      const button = await screen.findByRole('button', { name: 'Disconnect' });
      await userEvent.click(button);
    };
    const callsTo = (appActionId: string) =>
      createWithResponse.mock.calls.filter(([ids]) => ids.appActionId === appActionId);

    it('asks for confirmation and disconnects when confirmed', async () => {
      mockSdk.dialogs.openConfirm.mockResolvedValue(true);
      await renderConnected();

      await waitFor(() => expect(callsTo('disconnectOauthAction')).toHaveLength(1));
      expect(mockSdk.dialogs.openConfirm).toHaveBeenCalledWith(
        expect.objectContaining({ intent: 'negative', confirmLabel: 'Disconnect' })
      );
    });

    it('stays connected when the confirmation is cancelled', async () => {
      mockSdk.dialogs.openConfirm.mockResolvedValue(false);
      await renderConnected();

      await waitFor(() => expect(mockSdk.dialogs.openConfirm).toHaveBeenCalled());
      expect(callsTo('disconnectOauthAction')).toHaveLength(0);
    });
  });
});
