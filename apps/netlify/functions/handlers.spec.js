import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler as appEventHandler } from './appEventHandler';
import { handler as buildHookHandler } from './handleNetlifyBuild';
import { handler as deleteBuildHookIdsHandler } from './deleteBuildHookIds';

const hookId = 'my-build-hook';
const netlifyUrl = (id) => `https://api.netlify.com/build_hooks/${id}`;

describe('functions', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200 }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('handleBuildHook', () => {
    const context = {
      appInstallationParameters: { siteNames: 'my-site', buildHookIds: hookId },
    };

    it('fires the build hook of the site', async () => {
      const result = await buildHookHandler({ body: { siteName: 'my-site' } }, context);

      expect(fetch).toHaveBeenCalledWith(netlifyUrl(hookId), { method: 'POST' });
      expect(result).toEqual({ success: true });
    });

    it('returns the error when the site has no build hook', async () => {
      const result = buildHookHandler({ body: { siteName: 'unknown' } }, context);

      await expect(result).rejects.toThrow('Cannot find build hook');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('returns the error when Netlify rejects the build hook', async () => {
      fetch.mockResolvedValue({ ok: false, status: 404 });

      const result = buildHookHandler({ body: { siteName: 'my-site' } }, context);

      expect(result).rejects.toThrow('Netlify build hook responded with status 404');
    });
  });

  describe('deleteBuildHookIds', () => {
    const context = {
      appInstallationParameters: { buildHookIds: 'hook-1,hook-2', siteIds: 'site-1,site-2' },
    };
    const deleteUrl = (siteId, id) =>
      `https://api.netlify.com/api/v1/sites/${siteId}/build_hooks/${id}`;

    it('removes each build hook from its site', async () => {
      const result = await deleteBuildHookIdsHandler({ body: { accessToken: 'token' } }, context);

      expect(fetch).toHaveBeenCalledWith(deleteUrl('site-1', 'hook-1'), {
        method: 'DELETE',
        headers: { Authorization: 'Bearer token' },
      });
      expect(fetch).toHaveBeenCalledWith(deleteUrl('site-2', 'hook-2'), expect.anything());
      expect(result).toEqual({ success: true, removed: 2, failed: 0 });
    });

    it('counts the hooks Netlify could not remove', async () => {
      fetch.mockResolvedValueOnce({ ok: false, status: 500 });

      const result = await deleteBuildHookIdsHandler({ body: { accessToken: 'token' } }, context);

      expect(result).toEqual({ success: true, removed: 1, failed: 1 });
    });

    it('fails without an access token', async () => {
      await expect(deleteBuildHookIdsHandler({ body: {} }, context)).rejects.toThrow(
        'Missing Netlify access token'
      );
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('appEventHandler', () => {
    const context = {
      appInstallationParameters: {
        buildHookIds: `${hookId},other-hook`,
        events: { [hookId]: { cts: 'post' }, 'other-hook': { cts: 'page' } },
      },
    };
    const entryEvent = (contentTypeId) => ({
      body: { sys: { type: 'Entry', contentType: { sys: { id: contentTypeId } } } },
    });

    it('fires only the hooks configured for the content type', async () => {
      await appEventHandler(entryEvent('post'), context);

      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledWith(netlifyUrl(hookId), { method: 'POST' });
    });

    it('fails when no hook is configured for the content type', async () => {
      await expect(appEventHandler(entryEvent('unknown'), context)).rejects.toThrow(
        'Missing build hook'
      );
      expect(fetch).not.toHaveBeenCalled();
    });

    it('fails for unsupported entity types', async () => {
      await expect(
        appEventHandler({ body: { sys: { type: 'ContentType' } } }, context)
      ).rejects.toThrow('Unsupported entity type');
    });
  });
});
