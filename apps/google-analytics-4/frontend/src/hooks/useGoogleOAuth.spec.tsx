import { act, render, waitFor } from '@testing-library/react';
import { vi, type MockInstance } from 'vitest';
import { useGoogleOAuth } from './useGoogleOAuth';
import { DEV_CALLBACK_ORIGIN, PROD_CALLBACK_ORIGIN } from '../oauthOrigins';

type HookResult = ReturnType<typeof useGoogleOAuth>;

const AUTHORIZE_URL = 'https://accounts.google.com/auth';

const makeApi = () => ({
  initiateOauth: vi.fn().mockResolvedValue({ authorizeUrl: AUTHORIZE_URL }),
  completeOauth: vi.fn().mockResolvedValue({ connected: true }),
  checkOauthStatus: vi.fn().mockResolvedValue({ connected: false }),
  disconnectOauth: vi.fn().mockResolvedValue({ connected: false }),
});

const makeNotifier = () => ({ error: vi.fn(), success: vi.fn() });

const makePopup = () =>
  ({ closed: false, close: vi.fn(), location: { href: '' } } as unknown as Window & {
    closed: boolean;
  });

function setup(api = makeApi(), enabled = true) {
  const notifier = makeNotifier();
  const result: { current: HookResult } = { current: undefined as unknown as HookResult };
  const Harness = () => {
    result.current = useGoogleOAuth({ api, notifier, enabled });
    return null;
  };
  const view = render(<Harness />);
  return { api, notifier, result, ...view };
}

const sendMessage = (data: unknown, overrides: { origin?: string; source?: unknown } = {}) =>
  act(async () => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        origin: overrides.origin ?? DEV_CALLBACK_ORIGIN,
        source: (overrides.source ?? null) as MessageEventSource | null,
      })
    );
  });

describe('useGoogleOAuth', () => {
  let popup: ReturnType<typeof makePopup>;
  let openSpy: MockInstance<typeof window.open>;

  beforeEach(() => {
    popup = makePopup();
    openSpy = vi.spyOn(window, 'open').mockReturnValue(popup);
  });

  afterEach(() => {
    vi.useRealTimers();
    openSpy.mockRestore();
  });

  it('loads the connection status and stays idle when disabled', async () => {
    const connected = setup(
      { ...makeApi(), checkOauthStatus: vi.fn().mockResolvedValue({ connected: true }) },
      true
    );
    await waitFor(() => expect(connected.result.current.status).toBe('connected'));

    const disabled = setup(makeApi(), false);
    expect(disabled.result.current.status).toBe('loading');
    expect(disabled.api.checkOauthStatus).not.toHaveBeenCalled();
  });

  it('reports an error, not disconnected, when the status check fails, and can retry', async () => {
    const api = { ...makeApi(), checkOauthStatus: vi.fn().mockRejectedValue(new Error('x')) };
    const { result } = setup(api);
    await waitFor(() => expect(result.current.status).toBe('error'));

    api.checkOauthStatus.mockResolvedValue({ connected: true });
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe('connected'));
  });

  it('completes the flow for a message from the popup at a callback origin', async () => {
    const api = makeApi();
    api.checkOauthStatus
      .mockResolvedValueOnce({ connected: false })
      .mockResolvedValue({ connected: true });
    const { result, notifier } = setup(api);
    await waitFor(() => expect(result.current.status).toBe('disconnected'));

    await act(async () => {
      await result.current.connect();
    });
    expect(openSpy).toHaveBeenCalledWith('about:blank', '_blank', expect.any(String));
    expect(popup.location.href).toBe(AUTHORIZE_URL);
    expect(result.current.isBusy).toBe(true);

    await sendMessage({ type: 'oauth:complete', code: 'abc', state: 'xyz' }, { source: popup });

    await waitFor(() => expect(result.current.status).toBe('connected'));
    expect(api.completeOauth).toHaveBeenCalledWith('abc', 'xyz');
    expect(notifier.success).toHaveBeenCalled();
    expect(result.current.isBusy).toBe(false);
  });

  it.each([
    [
      'wrong origin',
      { origin: 'https://evil.test' },
      { type: 'oauth:complete', code: 'a', state: 'b' },
    ],
    [
      "the app's own origin",
      { origin: window.location.origin },
      { type: 'oauth:complete', code: 'a', state: 'b' },
    ],
    ['wrong source', { source: window }, { type: 'oauth:complete', code: 'a', state: 'b' }],
    ['wrong type', {}, { type: 'other', code: 'a', state: 'b' }],
    ['missing code', {}, { type: 'oauth:complete', state: 'b' }],
    ['empty state', {}, { type: 'oauth:complete', code: 'a', state: '' }],
    ['non-object data', {}, 'oauth:complete'],
  ])('ignores a message with %s', async (_name, overrides, data) => {
    const { result, api } = setup();
    await waitFor(() => expect(result.current.status).toBe('disconnected'));
    await act(async () => {
      await result.current.connect();
    });

    await sendMessage(data, { source: popup, ...overrides });

    expect(api.completeOauth).not.toHaveBeenCalled();
    expect(result.current.isBusy).toBe(true);
  });

  it('accepts the message from the production callback origin', async () => {
    const api = makeApi();
    api.checkOauthStatus
      .mockResolvedValueOnce({ connected: false })
      .mockResolvedValue({ connected: true });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.status).toBe('disconnected'));
    await act(async () => {
      await result.current.connect();
    });

    await sendMessage(
      { type: 'oauth:complete', code: 'abc', state: 'xyz' },
      { source: popup, origin: PROD_CALLBACK_ORIGIN }
    );

    await waitFor(() => expect(result.current.status).toBe('connected'));
    expect(api.completeOauth).toHaveBeenCalledWith('abc', 'xyz');
  });

  it('completes only once for duplicate messages', async () => {
    const api = makeApi();
    api.checkOauthStatus.mockResolvedValue({ connected: true });
    const { result } = setup(api);
    await act(async () => {
      await result.current.connect();
    });

    const message = { type: 'oauth:complete', code: 'abc', state: 'xyz' };
    await sendMessage(message, { source: popup });
    await sendMessage(message, { source: popup });

    await waitFor(() => expect(result.current.status).toBe('connected'));
    expect(api.completeOauth).toHaveBeenCalledTimes(1);
  });

  it('resets when the popup is closed without a message', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = setup();
    await act(async () => {
      await result.current.connect();
    });
    expect(result.current.isBusy).toBe(true);

    popup.closed = true;
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    // grace tick: a message may still be on its way
    expect(result.current.isBusy).toBe(true);
    await act(async () => {
      vi.advanceTimersByTime(600);
    });

    expect(result.current.isBusy).toBe(false);
  });

  it('still completes when the popup closes just before its message arrives', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = makeApi();
    api.checkOauthStatus.mockResolvedValue({ connected: true });
    const { result } = setup(api);
    await act(async () => {
      await result.current.connect();
    });

    popup.closed = true;
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    await sendMessage({ type: 'oauth:complete', code: 'abc', state: 'xyz' }, { source: popup });

    await waitFor(() => expect(result.current.status).toBe('connected'));
    expect(api.completeOauth).toHaveBeenCalledWith('abc', 'xyz');
  });

  it('opens the popup before awaiting the authorize URL', async () => {
    const api = makeApi();
    api.initiateOauth.mockReturnValue(new Promise(() => {}));
    const { result } = setup(api);
    act(() => {
      void result.current.connect();
    });
    expect(openSpy).toHaveBeenCalled();
  });

  it('reports a blocked popup', async () => {
    openSpy.mockReturnValue(null);
    const { result, notifier } = setup();
    await act(async () => {
      await result.current.connect();
    });

    expect(notifier.error).toHaveBeenCalled();
    expect(result.current.isBusy).toBe(false);
  });

  it('reports a failure to start', async () => {
    const api = { ...makeApi(), initiateOauth: vi.fn().mockRejectedValue(new Error('x')) };
    const { result, notifier } = setup(api);
    await act(async () => {
      await result.current.connect();
    });

    expect(notifier.error).toHaveBeenCalled();
    expect(popup.close).toHaveBeenCalled();
    expect(result.current.isBusy).toBe(false);
  });

  it('retries the status check before giving up', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = makeApi();
    api.checkOauthStatus.mockResolvedValue({ connected: false });
    const { result, notifier } = setup(api);
    await act(async () => {
      await result.current.connect();
    });

    await sendMessage({ type: 'oauth:complete', code: 'abc', state: 'xyz' }, { source: popup });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    expect(api.checkOauthStatus.mock.calls.length).toBeGreaterThan(2);
    expect(notifier.error).toHaveBeenCalled();
    expect(result.current.status).toBe('disconnected');
    expect(result.current.isBusy).toBe(false);
  });

  it('disconnects', async () => {
    const api = { ...makeApi(), checkOauthStatus: vi.fn().mockResolvedValue({ connected: true }) };
    const { result, notifier } = setup(api);
    await waitFor(() => expect(result.current.status).toBe('connected'));

    await act(async () => {
      await result.current.disconnect();
    });

    expect(api.disconnectOauth).toHaveBeenCalled();
    expect(result.current.status).toBe('disconnected');
    expect(notifier.success).toHaveBeenCalled();
  });

  it('keeps the connection and reports an error when disconnect fails', async () => {
    const api = {
      ...makeApi(),
      checkOauthStatus: vi.fn().mockResolvedValue({ connected: true }),
      disconnectOauth: vi.fn().mockRejectedValue(new Error('x')),
    };
    const { result, notifier } = setup(api);
    await waitFor(() => expect(result.current.status).toBe('connected'));

    await act(async () => {
      await result.current.disconnect();
    });

    expect(result.current.status).toBe('connected');
    expect(notifier.error).toHaveBeenCalled();
  });

  it('removes the listener and closes the popup on unmount', async () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { result, unmount, api } = setup();
    await act(async () => {
      await result.current.connect();
    });

    unmount();

    expect(removeSpy).toHaveBeenCalledWith('message', expect.any(Function));
    expect(popup.close).toHaveBeenCalled();

    await sendMessage({ type: 'oauth:complete', code: 'abc', state: 'xyz' }, { source: popup });
    expect(api.completeOauth).not.toHaveBeenCalled();
    removeSpy.mockRestore();
  });
  describe('sign-in popup', () => {
    it.each([
      ['another host', 'https://evil.test/auth'],
      ['a lookalike host', 'https://accounts.google.com.evil.test/auth'],
      ['plain http', 'http://accounts.google.com/auth'],
      ['a javascript url', 'javascript:alert(1)'],
      ['a relative url', '/auth'],
    ])('never navigates the popup to %s', async (_name, authorizeUrl) => {
      const api = { ...makeApi(), initiateOauth: vi.fn().mockResolvedValue({ authorizeUrl }) };
      const { result, notifier } = setup(api);
      await act(async () => {
        await result.current.connect();
      });

      expect(popup.location.href).toBe('');
      expect(popup.close).toHaveBeenCalled();
      expect(notifier.error).toHaveBeenCalled();
      expect(result.current.isBusy).toBe(false);
    });

    it('tells the user when access was denied', async () => {
      const { result, notifier } = setup();
      await act(async () => {
        await result.current.connect();
      });

      await sendMessage({ type: 'oauth:error', error: 'access_denied' }, { source: popup });

      expect(notifier.error).toHaveBeenCalledWith(expect.stringContaining('not granted'));
      expect(result.current.isBusy).toBe(false);
    });

    it('tells the user when Google reports another error', async () => {
      const { result, notifier } = setup();
      await act(async () => {
        await result.current.connect();
      });

      await sendMessage({ type: 'oauth:error', error: 'server_error' }, { source: popup });

      expect(notifier.error).toHaveBeenCalledWith(expect.stringContaining('could not sign you in'));
      expect(result.current.isBusy).toBe(false);
    });

    it('tells the user when the popup was closed early', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { result, notifier } = setup();
      await act(async () => {
        await result.current.connect();
      });

      popup.closed = true;
      await act(async () => {
        vi.advanceTimersByTime(1100);
      });

      expect(notifier.error).toHaveBeenCalledWith(expect.stringContaining('closed'));
      expect(result.current.isBusy).toBe(false);
    });

    it('closes the popup when the page is closed mid sign-in', async () => {
      const { result } = setup();
      await act(async () => {
        await result.current.connect();
      });

      window.dispatchEvent(new Event('pagehide'));

      expect(popup.close).toHaveBeenCalled();
    });
  });

  describe('when a request times out after it already ran', () => {
    it('shows connected when completing the connection fails but Google is connected', async () => {
      const api = {
        ...makeApi(),
        completeOauth: vi.fn().mockRejectedValue(new Error('timeout')),
      };
      api.checkOauthStatus
        .mockResolvedValueOnce({ connected: false })
        .mockResolvedValue({ connected: true });
      const { result, notifier } = setup(api);
      await waitFor(() => expect(result.current.status).toBe('disconnected'));
      await act(async () => {
        await result.current.connect();
      });

      await sendMessage({ type: 'oauth:complete', code: 'abc', state: 'xyz' }, { source: popup });

      await waitFor(() => expect(result.current.status).toBe('connected'));
      expect(notifier.success).toHaveBeenCalled();
      expect(notifier.error).not.toHaveBeenCalled();
    });

    it('shows disconnected when disconnecting fails but the connection is gone', async () => {
      const api = {
        ...makeApi(),
        disconnectOauth: vi.fn().mockRejectedValue(new Error('timeout')),
      };
      api.checkOauthStatus
        .mockResolvedValueOnce({ connected: true })
        .mockResolvedValue({ connected: false });
      const { result, notifier } = setup(api);
      await waitFor(() => expect(result.current.status).toBe('connected'));

      await act(async () => {
        await result.current.disconnect();
      });

      expect(result.current.status).toBe('disconnected');
      expect(notifier.success).toHaveBeenCalled();
    });

    it('shows the status check error when the real status cannot be read either', async () => {
      const api = {
        ...makeApi(),
        disconnectOauth: vi.fn().mockRejectedValue(new Error('timeout')),
      };
      api.checkOauthStatus
        .mockResolvedValueOnce({ connected: true })
        .mockRejectedValue(new Error('down'));
      const { result, notifier } = setup(api);
      await waitFor(() => expect(result.current.status).toBe('connected'));

      await act(async () => {
        await result.current.disconnect();
      });

      expect(result.current.status).toBe('error');
      expect(notifier.error).toHaveBeenCalled();
    });
  });
});
