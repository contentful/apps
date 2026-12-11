import { afterEach, describe, expect, it, vi } from 'vitest';

import OptimizelyClient from './optimizely-client';

const projects = [
  { id: 1, name: 'Feature project', platform: 'custom', status: 'active' },
  { id: 2, name: 'Web project', platform: 'web', status: 'active' },
  { id: 3, name: 'iOS project', platform: 'ios', status: 'active' },
  { id: 4, name: 'Android project', platform: 'android', status: 'active' },
  { id: 5, name: 'Archived feature project', platform: 'custom', status: 'archived' },
];

function makeClient(project) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(projects) }))
  );

  return new OptimizelyClient({ project, accessToken: 'token', onReauth: () => {} });
}

describe('OptimizelyClient getProjects', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('only returns active projects on the custom platform', async () => {
    const client = makeClient(undefined);

    const result = await client.getProjects();

    expect(result.map((project) => project.name)).toEqual(['Feature project']);
  });

  it('keeps the configured project even if it is not on the custom platform', async () => {
    const client = makeClient('2');

    const result = await client.getProjects();

    expect(result.map((project) => project.name)).toEqual(['Feature project', 'Web project']);
  });
});
