import { render, screen, waitFor } from '@testing-library/react';
import ApiAccessSection from './ApiAccessSection';
import { mockSdk, mockCma } from '../../../../test/mocks';
import { vi } from 'vitest';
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
  const callbacks = {
    onAccountSummariesChange: vi.fn(),
    onHasServiceCheckErrorsChange: vi.fn(),
    onIsApiAccessLoading: vi.fn(),
  };
  render(<ApiAccessSection isAppInstalled={isAppInstalled} parameters={{}} {...callbacks} />);
  return callbacks;
};

describe('ApiAccessSection', () => {
  beforeEach(() => {
    createWithResponse.mockReset();
  });

  it('does not call any action before the app is installed', () => {
    renderSection(false);

    expect(screen.getByText(/Save to install the app/)).toBeInTheDocument();
    expect(createWithResponse).not.toHaveBeenCalled();
  });

  it('reports errors and no accounts while disconnected', async () => {
    respond({ checkOauthStatusAction: { connected: false } });
    const callbacks = renderSection(true);

    expect(await screen.findByRole('button', { name: 'Connect with Google' })).toBeInTheDocument();
    await waitFor(() => expect(callbacks.onHasServiceCheckErrorsChange).toHaveBeenCalledWith(true));
    expect(callbacks.onAccountSummariesChange).toHaveBeenCalledWith([]);
  });

  it('loads the account summaries when connected', async () => {
    respond({
      checkOauthStatusAction: { connected: true },
      listAccountSummariesAction: { accountSummaries: [mockAccountSummary] },
    });
    const callbacks = renderSection(true);

    await waitFor(() =>
      expect(callbacks.onAccountSummariesChange).toHaveBeenCalledWith([mockAccountSummary])
    );
    expect(callbacks.onHasServiceCheckErrorsChange).toHaveBeenLastCalledWith(false);
    expect(callbacks.onIsApiAccessLoading).toHaveBeenLastCalledWith(false);
  });

  it('shows the error when the account summaries fail to load', async () => {
    respond({
      checkOauthStatusAction: { connected: true },
      listAccountSummariesAction: new Error('Google is down'),
    });
    const callbacks = renderSection(true);

    expect(await screen.findByText('Google is down')).toBeInTheDocument();
    expect(callbacks.onHasServiceCheckErrorsChange).toHaveBeenLastCalledWith(true);
  });
});
