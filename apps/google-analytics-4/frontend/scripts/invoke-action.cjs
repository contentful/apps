// Calls a deployed app action through the CMA and prints the function's response.
// Usage: npm run invoke -- <actionId> [name=value ...]
// Example: npm run invoke -- runReportAction slug=/blog/my-post startDate=7daysAgo
const { createClient } = require('contentful-management');

const {
  CONTENTFUL_ACCESS_TOKEN,
  CONTENTFUL_SPACE_ID,
  CONTENTFUL_ENVIRONMENT_ID = 'master',
  CONTENTFUL_APP_DEF_ID,
} = process.env;

const [appActionId, ...pairs] = process.argv.slice(2);

if (!CONTENTFUL_ACCESS_TOKEN || !CONTENTFUL_SPACE_ID || !CONTENTFUL_APP_DEF_ID || !appActionId) {
  console.error(
    'Usage: npm run invoke -- <actionId> [name=value ...]\n' +
      'Needs CONTENTFUL_ACCESS_TOKEN, CONTENTFUL_SPACE_ID and CONTENTFUL_APP_DEF_ID ' +
      '(CONTENTFUL_ENVIRONMENT_ID defaults to master).\n' +
      'Action ids are in contentful-app-manifest.json.'
  );
  process.exit(1);
}

const parameters = {};
for (const pair of pairs) {
  const index = pair.indexOf('=');
  if (index < 1) {
    console.error(`Expected name=value, got "${pair}"`);
    process.exit(1);
  }
  parameters[pair.slice(0, index)] = pair.slice(index + 1);
}

async function main() {
  const client = createClient({ accessToken: CONTENTFUL_ACCESS_TOKEN }, { type: 'plain' });
  const call = await client.appActionCall.createWithResponse(
    {
      spaceId: CONTENTFUL_SPACE_ID,
      environmentId: CONTENTFUL_ENVIRONMENT_ID,
      appDefinitionId: CONTENTFUL_APP_DEF_ID,
      appActionId,
    },
    { parameters }
  );

  let body;
  try {
    body = JSON.parse(call.response.body);
  } catch {
    throw new Error(`Response is not JSON: ${call.response.body}`);
  }

  console.log(JSON.stringify(body, null, 2));
  // functions return failures as `{ errors }` instead of throwing
  if (body && typeof body === 'object' && 'errors' in body) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
