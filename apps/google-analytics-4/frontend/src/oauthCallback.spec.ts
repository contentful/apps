import { vi } from 'vitest';
import { handleOAuthCallback, OAUTH_COMPLETE_MESSAGE } from './oauthCallback';

const makeWindow = (search: string, opener: Window | null) =>
  ({
    location: { search, origin: 'https://app.example.test' },
    opener,
    close: vi.fn(),
  }) as unknown as Window;

const makeOpener = () => ({ postMessage: vi.fn() }) as unknown as Window;

describe('handleOAuthCallback', () => {
  it('posts code and state to the opener with an explicit target origin, then closes', () => {
    const opener = makeOpener();
    const win = makeWindow('?code=abc&state=xyz', opener);

    expect(handleOAuthCallback(win)).toBe(true);
    expect(opener.postMessage).toHaveBeenCalledWith(
      { type: OAUTH_COMPLETE_MESSAGE, code: 'abc', state: 'xyz' },
      'https://app.example.test'
    );
    expect(win.close).toHaveBeenCalled();
  });

  it('closes without posting when consent was denied', () => {
    const opener = makeOpener();
    const win = makeWindow('?error=access_denied&state=xyz', opener);

    expect(handleOAuthCallback(win)).toBe(true);
    expect(opener.postMessage).not.toHaveBeenCalled();
    expect(win.close).toHaveBeenCalled();
  });

  it('does not post when state is missing', () => {
    const opener = makeOpener();
    expect(handleOAuthCallback(makeWindow('?code=abc', opener))).toBe(true);
    expect(opener.postMessage).not.toHaveBeenCalled();
  });

  it('boots the app normally without an opener', () => {
    const win = makeWindow('?code=abc&state=xyz', null);
    expect(handleOAuthCallback(win)).toBe(false);
    expect(win.close).not.toHaveBeenCalled();
  });

  it('boots the app normally without code or error', () => {
    const opener = makeOpener();
    expect(handleOAuthCallback(makeWindow('?foo=bar', opener))).toBe(false);
    expect(opener.postMessage).not.toHaveBeenCalled();
  });
});
