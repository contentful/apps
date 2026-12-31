import { render, screen, waitFor } from '@testing-library/react';
import { mockSdk, mockCma } from '../../../../test/mocks';
import GoogleAnalyticsConfigPage from 'components/config-screen/GoogleAnalyticsConfigPage/GoogleAnalyticsConfigPage';
import { vi } from 'vitest';
import { mockAccountSummary } from '../../../../test/mocks/api/mockData';

vi.mock('@contentful/react-apps-toolkit', () => ({
  useSDK: () => mockSdk,
  useCMA: () => mockCma,
}));

vi.mock('contentful-management', () => ({
  createClient: () => mockCma,
}));

const createWithResponse = vi.fn();
mockCma.appActionCall = { createWithResponse };

// Map each action id to its response body, or to an Error to make the call fail
const respond = (handlers: Record<string, unknown>) => {
  createWithResponse.mockImplementation(async (ids: { appActionId: string }) => {
    const body = handlers[ids.appActionId];
    if (body instanceof Error) throw body;
    if (body === undefined) throw new Error(`unexpected action ${ids.appActionId}`);
    return { response: { body: JSON.stringify(body) } };
  });
};

// Helper to mock users clicking "save" -- return result of the callback passed to onConfigure()
const saveAppInstallation = () => {
  // We manually call the LAST onConfigure() callback (this is important, as earlier calls have stale data)
  return mockSdk.app.onConfigure.mock.calls.at(-1)[0]();
};

describe('Google Analytics Page (not installed)', () => {
  beforeEach(() => {
    mockSdk.app.getParameters.mockResolvedValue(null);
    mockSdk.app.isInstalled.mockResolvedValue(false);
    vi.clearAllMocks();
    createWithResponse.mockReset();
  });

  it('renders the connection card and asks to save first', async () => {
    render(<GoogleAnalyticsConfigPage />);

    expect(screen.getByText('API access')).toBeInTheDocument();
    expect(await screen.findByText(/Save to install the app/)).toBeInTheDocument();
    expect(screen.queryByText('Google Service Account Details')).toBeNull();
  });

  it('can be installed without a service account key', async () => {
    render(<GoogleAnalyticsConfigPage />);
    await screen.findByText(/Save to install the app/);

    const result = await saveAppInstallation();

    expect(result).toEqual({ parameters: {}, targetState: { EditorInterface: {} } });
    expect(createWithResponse).not.toHaveBeenCalled();
  });
});

// Shape an install had before the app used Google OAuth
const legacyServiceAccountKeyId = {
  id: 'KEY_ID',
  clientId: 'CLIENT_ID',
  clientEmail: 'reader@example.iam.gserviceaccount.com',
  projectId: 'PROJECT_ID',
};

describe('Google Analytics Page (installed)', () => {
  const legacyParameters = {
    serviceAccountKeyId: legacyServiceAccountKeyId,
    propertyId: 'properties/1234',
    contentTypes: {
      course: { slugField: 'shortDescription', urlPrefix: 'about' },
    },
  };

  beforeEach(() => {
    mockSdk.app.getParameters.mockResolvedValue(legacyParameters);
    mockSdk.app.isInstalled.mockResolvedValue(true);
    vi.clearAllMocks();
    createWithResponse.mockReset();
  });

  it('offers to connect and points out the previous service account key', async () => {
    respond({ checkOauthStatusAction: { connected: false } });
    render(<GoogleAnalyticsConfigPage />);

    expect(await screen.findByRole('button', { name: 'Connect with Google' })).toBeInTheDocument();
    expect(screen.getByText(/used a service account key before/)).toBeInTheDocument();
  });

  it('shows the connection and loads the accounts when connected', async () => {
    respond({
      checkOauthStatusAction: { connected: true },
      listAccountSummariesAction: { accountSummaries: [] },
    });
    render(<GoogleAnalyticsConfigPage />);

    expect(await screen.findByText('Connected to Google')).toBeInTheDocument();
    await waitFor(() =>
      expect(createWithResponse).toHaveBeenCalledWith(
        expect.objectContaining({ appActionId: 'listAccountSummariesAction' }),
        expect.anything()
      )
    );
  });

  it('never changes the stored service account key when saving', async () => {
    respond({ checkOauthStatusAction: { connected: false } });
    render(<GoogleAnalyticsConfigPage />);
    await screen.findByRole('button', { name: 'Connect with Google' });

    const result = await saveAppInstallation();

    expect(result.parameters.serviceAccountKeyId).toEqual(legacyServiceAccountKeyId);
    expect(result.parameters.propertyId).toBe('properties/1234');
  });

  it('can save after disconnecting even when no property is saved', async () => {
    mockSdk.app.getParameters.mockResolvedValue({});
    respond({
      checkOauthStatusAction: { connected: false },
    });
    render(<GoogleAnalyticsConfigPage />);
    await screen.findByRole('button', { name: 'Connect with Google' });

    const result = await saveAppInstallation();

    expect(result).not.toBe(false);
    expect(mockSdk.notifier.error).not.toHaveBeenCalled();
  });

  it('requires a property when accounts are listed', async () => {
    mockSdk.app.getParameters.mockResolvedValue({});
    respond({
      checkOauthStatusAction: { connected: true },
      listAccountSummariesAction: { accountSummaries: [mockAccountSummary] },
    });
    render(<GoogleAnalyticsConfigPage />);
    await screen.findByTestId('accountPropertyDropdown');

    const result = await saveAppInstallation();

    expect(result).toBe(false);
    expect(mockSdk.notifier.error).toHaveBeenCalledWith('A valid property selection is required');
  });

  it('does not report the saved property as deleted when the accounts fail to load', async () => {
    respond({
      checkOauthStatusAction: { connected: true },
      listAccountSummariesAction: new Error('Google is down'),
    });
    render(<GoogleAnalyticsConfigPage />);

    expect(await screen.findByText('Google is down')).toBeInTheDocument();
    expect(screen.queryByTestId('errorIcon')).toBeNull();
    expect(screen.queryByText(/no longer available/)).toBeNull();
  });

  it('still finishes loading when the installation state cannot be read', async () => {
    mockSdk.app.isInstalled.mockRejectedValue(new Error('boom'));
    respond({ checkOauthStatusAction: { connected: false } });
    render(<GoogleAnalyticsConfigPage />);

    await waitFor(() => expect(mockSdk.app.setReady).toHaveBeenCalled());
  });
});
