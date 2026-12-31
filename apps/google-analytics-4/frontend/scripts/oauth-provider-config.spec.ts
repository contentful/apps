import { describe, expect, it } from 'vitest';
import config from '../oauth-provider-config.json';
import { appOriginsFor } from '../src/oauthOrigins';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const script = require('./oauth-provider-config.cjs');

const env = {
  CONTENTFUL_ORG_ID: 'devOrg',
  DEV_TESTING_ORG_ID: 'testOrg',
  DEFINITIONS_ORG_ID: 'prodOrg',
};

describe('oauth-provider-config', () => {
  it('resolves every target to an https ctfapps.net redirect with a matching callback host', () => {
    Object.keys(config.targets).forEach((name) => {
      const { where, declared } = script.resolveTarget(config, name, env);
      expect(where.apiHost).toBe('api.contentful.com');
      const redirect = new URL(declared.redirectUri);
      expect(redirect.protocol).toBe('https:');
      expect(redirect.hostname.endsWith('.ctfapps.net')).toBe(true);
      expect(redirect.pathname).toBe('/index.html');
      expect(appOriginsFor(redirect.origin).length).toBeGreaterThan(0);
    });
  });

  it('reads organization IDs from the environment', () => {
    expect(script.resolveTarget(config, 'dev', env).where.organizationId).toBe('devOrg');
    expect(script.resolveTarget(config, 'test', env).where.organizationId).toBe('testOrg');
    expect(() => script.resolveTarget(config, 'production', {})).toThrow(/DEFINITIONS_ORG_ID/);
  });

  it('asks only for analytics.readonly', () => {
    expect(config.shared.scopes).toBe('https://www.googleapis.com/auth/analytics.readonly');
  });

  it('never stores a client secret in the file', () => {
    expect(JSON.stringify(config)).not.toMatch(/clientSecret"/);
  });

  it('rejects unknown fields and unknown targets', () => {
    const bad = { shared: { foo: 1 }, targets: { dev: config.targets.dev } };
    expect(() => script.resolveTarget(bad, 'dev', env)).toThrow(/unknown fields: foo/);
    expect(() => script.resolveTarget(config, 'nope', env)).toThrow(/Unknown target/);
  });

  it('diffs against the stored config and sends the secret only when needed', () => {
    const { declared } = script.resolveTarget(config, 'dev', env);
    expect(script.diffConfig(declared, undefined)).toContain('clientId');
    expect(script.needsSecret(undefined, [])).toBe(true);

    const stored = { ...declared, clientSecretFingerprint: 'f' };
    expect(script.diffConfig(declared, stored)).toEqual([]);

    const changedRedirect = script.diffConfig({ ...declared, redirectUri: 'https://x' }, stored);
    expect(changedRedirect).toEqual(['redirectUri']);
    expect(script.needsSecret(stored, changedRedirect)).toBe(false);

    const changedToken = script.diffConfig({ ...declared, tokenUrl: 'https://x' }, stored);
    expect(script.needsSecret(stored, changedToken)).toBe(true);
  });

  it('flags placeholder values and redacts the secret', () => {
    const { declared } = script.resolveTarget(config, 'dev', env);
    expect(script.placeholderFields(declared)).toEqual(['clientId']);
    expect(script.redact('bad s3cret here', 's3cret')).toBe('bad [redacted] here');
  });
});
