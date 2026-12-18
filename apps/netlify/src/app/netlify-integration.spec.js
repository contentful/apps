import * as NetlifyIntegration from '../../src/app/netlify-integration';
import * as NetlifyClient from '../../src/app/netlify-client';
import { vi } from 'vitest';
vi.mock('../../src/app/netlify-client');

describe('netlify-integration', () => {
  beforeEach(() => {
    NetlifyClient.createBuildHook.mockImplementation(() => {
      return Promise.resolve({ id: 'build-hook-id-1' });
    });
  });

  describe('install', () => {
    it('creates build hooks', async () => {
      const config = await NetlifyIntegration.install({
        config: {
          sites: [
            {
              name: 'Site 1',
              netlifySiteId: 'id1',
              netlifySiteName: 'foo-bar',
              netlifySiteUrl: 'https://foo-bar.netlify.com',
            },
          ],
        },
        accessToken: 'token',
      });

      expect(NetlifyClient.createBuildHook).toHaveBeenCalledTimes(1);
      expect(NetlifyClient.createBuildHook).toHaveBeenCalledWith('id1', 'token');

      expect(config).toEqual({
        sites: [
          {
            buildHookId: 'build-hook-id-1',
            name: 'Site 1',
            netlifySiteId: 'id1',
            netlifySiteName: 'foo-bar',
            netlifySiteUrl: 'https://foo-bar.netlify.com',
          },
        ],
      });
    });

    it('validates config', () => {
      const configs = [
        [{ sites: [] }, expect.stringMatching(/at least one/)],
        [{ sites: [{ netlifySiteId: 'x', name: '' }] }, expect.stringMatching(/provide a name/)],
        [
          {
            sites: [
              { netlifySiteId: 'x', name: 'x' },
              { netlifySiteId: 'y', name: 'x' },
            ],
          },
          expect.stringMatching(/must be unique/),
        ],
      ];

      expect.assertions(3);

      configs.forEach(async ([config, expected]) => {
        try {
          await NetlifyIntegration.install({ config });
        } catch (err) {
          expect(err.message).toEqual(expected);
        }
      });
    });
  });

  describe('update', () => {
    it('removes existing hooks and continues as in installation', async () => {
      const notificationHooks = [
        'notification-hook-id-1',
        'notification-hook-id-2',
        'notification-hook-id-3',
      ];

      await NetlifyIntegration.update({
        config: {
          netlifyHookIds: notificationHooks,
          sites: [
            {
              buildHookId: 'build-hook-id-1',
              name: 'Site 1',
              netlifySiteId: 'id1',
              netlifySiteName: 'foo-bar',
              netlifySiteUrl: 'https://foo-bar.netlify.com',
            },
          ],
        },
        accessToken: 'token',
      });

      expect(NetlifyClient.deleteBuildHook).toHaveBeenCalledTimes(1);
      expect(NetlifyClient.deleteBuildHook).toHaveBeenCalledWith('id1', 'build-hook-id-1', 'token');

      expect(NetlifyClient.deleteNotificationHook).toHaveBeenCalledTimes(3);
      notificationHooks.forEach((id) => {
        expect(NetlifyClient.deleteNotificationHook).toHaveBeenCalledWith(id, 'token');
      });

      // do the regular installation...
      expect(NetlifyClient.createBuildHook).toHaveBeenCalledTimes(2);
      expect(NetlifyClient.createNotificationHook).toHaveBeenCalledTimes(6);
    });
  });
});
