import { act, render, waitFor } from '@testing-library/react';
import { vi, type MockInstance } from 'vitest';
import { useGoogleOAuth } from './useGoogleOAuth';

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
  ({ closed: false, close: vi.fn() }) as unknown as Window & { closed: boolean };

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
        origin: overrides.origin ?? window.location.origin,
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
    await waitFor(() => expect(connected.result.current.isConnected).toBe(true));

    const disabled = setup(makeApi(), false);
    expect(disabled.result.current.isConnected).toBeUndefined();
    expect(disabled.api.checkOauthStatus).not.toHaveBeenCalled();
  });

  it('treats a failing status check as disconnected', async () => {
    const api = { ...makeApi(), checkOauthStatus: vi.fn().mockRejectedValue(new Error('x')) };
    const { result } = setup(api);
    await waitFor(() => expect(result.current.isConnected).toBe(false));
  });

  it('completes the flow for a message from the popup at our origin', async () => {
    const api = makeApi();
    api.checkOauthStatus
      .mockResolvedValueOnce({ connected: false })
      .mockResolvedValue({ connected: true });
    const { result, notifier } = setup(api);
    await waitFor(() => expect(result.current.isConnected).toBe(false));

    await act(async () => {
      await result.current.connect();
    });
    expect(openSpy).toHaveBeenCalledWith(AUTHORIZE_URL, '_blank', expect.any(String));
    expect(result.current.isBusy).toBe(true);

    await sendMessage({ type: 'oauth:complete', code: 'abc', state: 'xyz' }, { source: popup });

    await waitFor(() => expect(result.current.isConnected).toBe(true));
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
    ['wrong source', { source: window }, { type: 'oauth:complete', code: 'a', state: 'b' }],
    ['wrong type', {}, { type: 'other', code: 'a', state: 'b' }],
    ['missing code', {}, { type: 'oauth:complete', state: 'b' }],
    ['empty state', {}, { type: 'oauth:complete', code: 'a', state: '' }],
    ['non-object data', {}, 'oauth:complete'],
  ])('ignores a message with %s', async (_name, overrides, data) => {
    const { result, api } = setup();
    await waitFor(() => expect(result.current.isConnected).toBe(false));
    await act(async () => {
      await result.current.connect();
    });

    await sendMessage(data, { source: popup, ...overrides });

    expect(api.completeOauth).not.toHaveBeenCalled();
    expect(result.current.isBusy).toBe(true);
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

    await waitFor(() => expect(result.current.isConnected).toBe(true));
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

    expect(result.current.isBusy).toBe(false);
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
    expect(result.current.isConnected).toBe(false);
    expect(result.current.isBusy).toBe(false);
  });

  it('disconnects', async () => {
    const api = { ...makeApi(), checkOauthStatus: vi.fn().mockResolvedValue({ connected: true }) };
    const { result, notifier } = setup(api);
    await waitFor(() => expect(result.current.isConnected).toBe(true));

    await act(async () => {
      await result.current.disconnect();
    });

    expect(api.disconnectOauth).toHaveBeenCalled();
    expect(result.current.isConnected).toBe(false);
    expect(notifier.success).toHaveBeenCalled();
  });

  it('keeps the connection and reports an error when disconnect fails', async () => {
    const api = {
      ...makeApi(),
      checkOauthStatus: vi.fn().mockResolvedValue({ connected: true }),
      disconnectOauth: vi.fn().mockRejectedValue(new Error('x')),
    };
    const { result, notifier } = setup(api);
    await waitFor(() => expect(result.current.isConnected).toBe(true));

    await act(async () => {
      await result.current.disconnect();
    });

    expect(result.current.isConnected).toBe(true);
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
});
