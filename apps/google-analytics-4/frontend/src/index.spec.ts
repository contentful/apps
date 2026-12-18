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

    await import('./index');
    await flush();

    expect(postMessage).toHaveBeenCalledWith(
      { type: 'oauth:complete', code: 'abc', state: 'xyz' },
      window.location.origin
    );
    expect(close).toHaveBeenCalled();
    expect(bootstrapLoaded).not.toHaveBeenCalled();
    expect(sentryInit).not.toHaveBeenCalled();
    close.mockRestore();
  });

  it('loads the app on a normal URL', async () => {
    await import('./index');
    await flush();

    expect(bootstrapLoaded).toHaveBeenCalled();
  });
});
