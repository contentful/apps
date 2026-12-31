import { vi } from 'vitest';

const sentryInit = vi.fn();
const bootstrapLoaded = vi.fn();

vi.mock('@sentry/react', () => ({ init: sentryInit }));
vi.mock('./bootstrap', () => {
  bootstrapLoaded();
  return {};
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('index', () => {
  beforeEach(() => {
    vi.resetModules();
    sentryInit.mockClear();
    bootstrapLoaded.mockClear();
  });

  afterEach(() => {
    window.history.pushState({}, '', '/');
    Object.defineProperty(window, 'opener', { value: null, configurable: true });
  });

  it('does not load Sentry or the app on the OAuth callback URL', async () => {
    const postMessage = vi.fn();
    const close = vi.spyOn(window, 'close').mockImplementation(() => {});
    Object.defineProperty(window, 'opener', { value: { postMessage }, configurable: true });
    window.history.pushState({}, '', '/?code=abc&state=xyz');
    // jsdom serves the page from localhost, which is not a callback host: treat it as one here.
    vi.doMock('./oauthOrigins', () => ({ appOriginsFor: () => ['https://app.example.test'] }));

    await import('./index');
    await flush();

    expect(postMessage).toHaveBeenCalledWith(
      { type: 'oauth:complete', code: 'abc', state: 'xyz' },
      'https://app.example.test'
    );
    expect(close).toHaveBeenCalled();
    expect(bootstrapLoaded).not.toHaveBeenCalled();
    expect(sentryInit).not.toHaveBeenCalled();
    close.mockRestore();
    vi.doUnmock('./oauthOrigins');
  });

  it('loads the app on a normal URL', async () => {
    await import('./index');
    await flush();

    expect(bootstrapLoaded).toHaveBeenCalled();
  });

  it('renders a fallback and logs when the app chunk fails to load', async () => {
    vi.doMock('./bootstrap', () => {
      throw new Error('chunk');
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    document.body.innerHTML = '<div id="root"></div>';

    await import('./index');
    await flush();

    expect(document.getElementById('root')?.textContent).toMatch(/Failed to load/);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
    vi.doUnmock('./bootstrap');
    document.body.innerHTML = '';
  });
});
