import { vi } from 'vitest';
import { handleOAuthCallback, OAUTH_COMPLETE_MESSAGE, OAUTH_ERROR_MESSAGE } from './oauthCallback';
import { DEV_CALLBACK_ORIGIN, PROD_CALLBACK_ORIGIN, appOriginsFor } from './oauthOrigins';

const makeWindow = (search: string, opener: Window | null, origin = DEV_CALLBACK_ORIGIN) =>
  ({
    location: {
      search,
      origin,
      href: `${origin}/index.html${search}`,
    },
    history: { state: null, replaceState: vi.fn() },
    opener,
    close: vi.fn(),
  } as unknown as Window);

const makeOpener = () => ({ postMessage: vi.fn() } as unknown as Window);

const postedOrigins = (opener: Window) =>
  vi.mocked(opener.postMessage).mock.calls.map(([, origin]) => origin);

describe('handleOAuthCallback', () => {
  it('posts code and state to each app origin of the dev callback host, then closes', () => {
    const opener = makeOpener();
    const win = makeWindow('?code=abc&state=xyz', opener);

    expect(handleOAuthCallback(win)).toBe(true);
    expect(opener.postMessage).toHaveBeenCalledWith(
      { type: OAUTH_COMPLETE_MESSAGE, code: 'abc', state: 'xyz' },
      'http://localhost:3000'
    );
    expect(postedOrigins(opener)).toEqual(appOriginsFor(DEV_CALLBACK_ORIGIN));
    expect(win.close).toHaveBeenCalled();
  });

  it('posts only to production app origins from the production callback host', () => {
    const opener = makeOpener();
    const win = makeWindow('?code=abc&state=xyz', opener, PROD_CALLBACK_ORIGIN);

    expect(handleOAuthCallback(win)).toBe(true);
    expect(postedOrigins(opener)).toEqual(appOriginsFor(PROD_CALLBACK_ORIGIN));
    expect(postedOrigins(opener)).not.toContain('http://localhost:3000');
  });

  it('never posts to a wildcard origin', () => {
    const opener = makeOpener();
    handleOAuthCallback(makeWindow('?code=abc&state=xyz', opener));
    expect(postedOrigins(opener)).not.toContain('*');
  });

  it('sends the code nowhere on an unknown host, removes it and closes', () => {
    const opener = makeOpener();
    const win = makeWindow('?code=abc&state=xyz', opener, 'https://evil.test');

    expect(handleOAuthCallback(win)).toBe(true);
    expect(opener.postMessage).not.toHaveBeenCalled();
    expect(win.close).toHaveBeenCalled();
    const [, , url] = vi.mocked(win.history.replaceState).mock.calls[0];
    expect(String(url)).toBe('https://evil.test/index.html');
  });

  it('tells the opener when consent was denied, then closes', () => {
    const opener = makeOpener();
    const win = makeWindow('?error=access_denied&state=xyz', opener);

    expect(handleOAuthCallback(win)).toBe(true);
    expect(opener.postMessage).toHaveBeenCalledWith(
      { type: OAUTH_ERROR_MESSAGE, error: 'access_denied' },
      'http://localhost:3000'
    );
    expect(win.close).toHaveBeenCalled();
  });

  it('reports an invalid response when state is missing', () => {
    const opener = makeOpener();
    const win = makeWindow('?code=abc', opener);
    expect(handleOAuthCallback(win)).toBe(true);
    expect(opener.postMessage).toHaveBeenCalledWith(
      { type: OAUTH_ERROR_MESSAGE, error: 'invalid_response' },
      'http://localhost:3000'
    );
  });

  it('boots normally without an opener, but removes the code from the address bar', () => {
    const win = makeWindow('?code=abc&state=xyz&keep=1', null);
    expect(handleOAuthCallback(win)).toBe(false);
    expect(win.close).not.toHaveBeenCalled();
    const [, , url] = vi.mocked(win.history.replaceState).mock.calls[0];
    expect(String(url)).toBe(`${DEV_CALLBACK_ORIGIN}/index.html?keep=1`);
  });

  it('boots the app normally without code or error', () => {
    const opener = makeOpener();
    expect(handleOAuthCallback(makeWindow('?foo=bar', opener))).toBe(false);
    expect(opener.postMessage).not.toHaveBeenCalled();
  });
});
