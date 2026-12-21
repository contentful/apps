// Plans or applies the Functions OAuth provider config for one target, from oauth-provider-config.json.
// Usage: npm run oauth-config -- <dev|test|production> [--apply]
// Needs CONTENTFUL_ACCESS_TOKEN: a personal access token (not an app token) that can update
// App Definitions in the target's organization. The route only works for internal organizations.
// Reads GOOGLE_OAUTH_CLIENT_SECRET only when the write must send the secret.
const fs = require('fs');
const path = require('path');

const CONFIG_PATH = path.join(__dirname, '..', 'oauth-provider-config.json');

const COMPARED_FIELDS = [
  'tokenScope',
  'authorizeUrl',
  'tokenUrl',
  'refreshUrl',
  'revokeUrl',
  'redirectUri',
  'scopes',
  'clientId',
  'refreshTokenTTL',
  'accessTokenTTL',
];
// The API keeps the stored secret only while these are unchanged.
const SECRET_BOUND_FIELDS = ['tokenUrl', 'refreshUrl', 'revokeUrl'];
const TARGET_KEYS = ['apiHost', 'organizationId', 'appDefinitionId'];
const REDACTED = '[redacted]';

function resolveValue(value, env, label) {
  if (value && typeof value === 'object' && typeof value.env === 'string') {
    const resolved = env[value.env];
    if (!resolved) throw new Error(`${label} needs the ${value.env} environment variable`);
    return resolved;
  }
  return value;
}

/** Splits a target entry into where to write and what to write. */
function resolveTarget(file, name, env = process.env) {
  const entry = file.targets && file.targets[name];
  if (!entry) {
    throw new Error(
      `Unknown target "${name}". Known: ${Object.keys(file.targets || {}).join(', ')}`
    );
  }
  const where = {};
  const declared = { ...file.shared };
  Object.entries(entry).forEach(([key, value]) => {
    if (TARGET_KEYS.includes(key)) where[key] = resolveValue(value, env, `${name}.${key}`);
    else declared[key] = value;
  });
  TARGET_KEYS.forEach((key) => {
    if (!where[key]) throw new Error(`${name}.${key} is missing`);
  });
  const unknown = Object.keys(declared).filter((key) => !COMPARED_FIELDS.includes(key));
  if (unknown.length) throw new Error(`${name} has unknown fields: ${unknown.join(', ')}`);
  return { where, declared };
}

/** Fields whose declared value differs from the stored one; every field when nothing is stored. */
function diffConfig(declared, stored) {
  return COMPARED_FIELDS.filter((field) => {
    const want = declared[field];
    const have = stored ? stored[field] : undefined;
    return want !== have && !(want === undefined && have === undefined);
  });
}

function needsSecret(stored, changed) {
  return !stored || changed.some((field) => SECRET_BOUND_FIELDS.includes(field));
}

function placeholderFields(declared) {
  return Object.entries(declared)
    .filter(([, value]) => typeof value === 'string' && /[<>]/.test(value))
    .map(([field]) => field);
}

function redact(text, secret) {
  return secret ? String(text).split(secret).join(REDACTED) : String(text);
}

async function request(method, url, token, body) {
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, json: text ? safeJson(text) : undefined, text };
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function main(argv, env) {
  const [name, ...flags] = argv;
  const apply = flags.includes('--apply');
  if (!name || flags.some((flag) => flag !== '--apply')) {
    throw new Error('Usage: npm run oauth-config -- <dev|test|production> [--apply]');
  }
  const token = env.CONTENTFUL_ACCESS_TOKEN;
  if (!token) throw new Error('Set CONTENTFUL_ACCESS_TOKEN (a personal access token).');

  const file = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const { where, declared } = resolveTarget(file, name, env);
  const url = `https://${where.apiHost}/organizations/${where.organizationId}/app_definitions/${where.appDefinitionId}/oauth_provider_config`;

  const current = await request('GET', url, token);
  if (current.status !== 200 && current.status !== 404) {
    throw new Error(`GET failed with ${current.status}: ${current.text}`);
  }
  const stored = current.status === 200 ? current.json : undefined;
  const changed = diffConfig(declared, stored);
  const sendSecret = needsSecret(stored, changed);

  console.log(`Target ${name}: App Definition ${where.appDefinitionId} on ${where.apiHost}`);
  console.log(stored ? 'Stored config found.' : 'No stored config (404): this write creates it.');
  if (stored) {
    console.log(`  oauthEnabled: ${stored.oauthEnabled}, updatedAt: ${stored.updatedAt}`);
    console.log(`  clientSecretFingerprint: ${stored.clientSecretFingerprint}`);
  }
  if (changed.length === 0) {
    console.log('Unchanged.');
    return;
  }
  changed.forEach((field) =>
    console.log(
      `  ${field}: ${JSON.stringify(stored ? stored[field] : undefined)} -> ${JSON.stringify(
        declared[field]
      )}`
    )
  );
  if (sendSecret) console.log(`  clientSecret: ${REDACTED} (will be sent)`);

  if (!apply) {
    console.log('Plan only. Re-run with --apply to write.');
    return;
  }
  const placeholders = placeholderFields(declared);
  if (placeholders.length) {
    throw new Error(`Replace the placeholder values first: ${placeholders.join(', ')}`);
  }
  const secret = sendSecret ? env.GOOGLE_OAUTH_CLIENT_SECRET : undefined;
  if (sendSecret && !secret) {
    throw new Error('This write must send the secret: set GOOGLE_OAUTH_CLIENT_SECRET.');
  }
  const body = secret ? { ...declared, clientSecret: secret } : declared;
  const result = await request('PUT', url, token, body);
  if (result.status < 200 || result.status >= 300) {
    // The error body can echo the request, secret included.
    throw new Error(`PUT failed with ${result.status}: ${redact(result.text, secret)}`);
  }
  const saved = result.json || {};
  console.log(`${stored ? 'Updated' : 'Created'}. updatedAt: ${saved.updatedAt}`);
  console.log(`  clientSecretFingerprint: ${saved.clientSecretFingerprint}`);
  if (saved.oauthEnabled === false) {
    console.warn(
      'Warning: oauthEnabled is false. The App Definition is not enabled for the OAuth SDK yet; ask the Contentful platform team to enable it.'
    );
  }
}

module.exports = { resolveTarget, diffConfig, needsSecret, placeholderFields, redact, main };

if (require.main === module) {
  main(process.argv.slice(2), process.env).catch((error) => {
    console.error(redact(error.message, process.env.GOOGLE_OAUTH_CLIENT_SECRET));
    process.exit(1);
  });
}
