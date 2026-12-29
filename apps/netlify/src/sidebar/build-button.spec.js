import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import NetlifySidebarBuildButton from './build-button';

const buildHookId = 'my-build-hook';

describe('build-button', () => {
  describe('build', () => {
    let sdk;
    let button;

    beforeEach(() => {
      sdk = { notifier: { success: vi.fn(), error: vi.fn() } };
      button = new NetlifySidebarBuildButton({
        sdk,
        site: { name: 'my-site', netlifySiteId: 'site-id', buildHookId },
      });
      button.setState = vi.fn();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200 }));
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('triggers the build hook and notifies success', async () => {
      await button.build();

      expect(fetch).toHaveBeenCalledWith(`https://api.netlify.com/build_hooks/${buildHookId}`, {
        method: 'POST',
      });
      expect(button.setState).toHaveBeenNthCalledWith(1, {
        status: 'Building...',
        busy: true,
        ok: true,
      });
      expect(button.setState).toHaveBeenLastCalledWith({
        busy: false,
        ok: true,
        info: undefined,
        status: 'Build website',
      });
      expect(sdk.notifier.success).toHaveBeenCalledWith('Build triggered successfully');
      expect(sdk.notifier.error).not.toHaveBeenCalled();
    });

    it('reports the failure when Netlify responds with !res.ok', async () => {
      fetch.mockResolvedValue({ ok: false, status: 404 });

      await button.build();

      expect(button.setState).toHaveBeenLastCalledWith({
        busy: false,
        ok: false,
        info: 'Build could not be triggered',
      });
      expect(sdk.notifier.error).toHaveBeenCalledWith('Failed to trigger the Netlify build');
      expect(sdk.notifier.success).not.toHaveBeenCalled();
    });

    it('reports the failure when fetch throws', async () => {
      fetch.mockRejectedValue(new Error('Network down'));

      await button.build();

      expect(button.setState).toHaveBeenLastCalledWith({
        busy: false,
        ok: false,
        info: 'Build could not be triggered: Network down',
      });
      expect(sdk.notifier.error).toHaveBeenCalledWith(
        'Failed to trigger the Netlify build:  Network down'
      );
      expect(sdk.notifier.success).not.toHaveBeenCalled();
    });
  });
});
