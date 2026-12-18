import { render, screen, waitFor } from '@testing-library/react';
import { mockSdk, mockCma } from '../../../../test/mocks';
import GoogleAnalyticsConfigPage from 'components/config-screen/GoogleAnalyticsConfigPage/GoogleAnalyticsConfigPage';
import { vi } from 'vitest';

vi.mock('@contentful/react-apps-toolkit', () => ({
  useSDK: () => mockSdk,
  useCMA: () => mockCma,
}));

vi.mock('contentful-management', () => ({
  createClient: () => mockCma,
}));

const createWithResponse = vi.fn();
mockCma.appActionCall = { createWithResponse };

const respondWith = (actionId: string, body: unknown) => {
  createWithResponse.mockImplementation(async (ids: { appActionId: string }) => {
    if (ids.appActionId !== actionId) throw new Error(`unexpected action ${ids.appActionId}`);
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
    mockSdk.app.getParameters.mockReturnValue(null);
    mockSdk.app.isInstalled.mockReturnValue(false);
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
    mockSdk.app.getParameters.mockReturnValue(legacyParameters);
    mockSdk.app.isInstalled.mockReturnValue(true);
    createWithResponse.mockReset();
  });

  it('offers to connect and points out the previous service account key', async () => {
    respondWith('checkOauthStatusAction', { connected: false });
    render(<GoogleAnalyticsConfigPage />);

    expect(await screen.findByRole('button', { name: 'Connect with Google' })).toBeInTheDocument();
    expect(screen.getByText(/used a service account key before/)).toBeInTheDocument();
  });

  it('shows the connection and loads the accounts when connected', async () => {
    createWithResponse.mockImplementation(async (ids: { appActionId: string }) => ({
      response: {
        body: JSON.stringify(
          ids.appActionId === 'listAccountSummariesAction'
            ? { accountSummaries: [] }
            : { connected: true }
        ),
      },
    }));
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
    respondWith('checkOauthStatusAction', { connected: false });
    render(<GoogleAnalyticsConfigPage />);
    await screen.findByRole('button', { name: 'Connect with Google' });

    const result = await saveAppInstallation();

    expect(result.parameters.serviceAccountKeyId).toEqual(legacyServiceAccountKeyId);
    expect(result.parameters.propertyId).toBe('properties/1234');
  });
});
