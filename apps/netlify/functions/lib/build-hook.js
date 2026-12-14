const BUILD_HOOKS_BASE_URL = 'https://api.netlify.com/build_hooks';
const NETLIFY_API_BASE_URL = 'https://api.netlify.com/api/v1';
const ASSET_TYPES = ['Asset', 'DeletedAsset'];
const VALID_EVENT_TYPES = ['Entry', 'DeletedEntry', ...ASSET_TYPES];

const validateParams = (parameters) => {
  if (!parameters?.buildHookIds || typeof parameters.buildHookIds !== 'string') {
    throw new Error('Missing build hook parameters in app installation');
  }
};

// Events are stored as a JSON string; older installations stored a plain object.
const parseEvents = (events) => {
  if (typeof events !== 'string') {
    return events || null;
  }

  try {
    return JSON.parse(events);
  } catch {
    return null;
  }
};

const filterHookIdsFromCT = ({ contentTypeId, isAsset }, parameters) => {
  const events = parseEvents(parameters.events);

  // for old params
  if (!events) {
    return [];
  }

  return parameters.buildHookIds.split(',').filter((hookId, position) => {
    // Events are a list aligned by position; older installations keyed them by build hook id
    const hookEvents = events[position] || events[hookId];
    if (!(hookEvents && (hookEvents.cts || hookEvents.assets))) {
      return false;
    }

    // either we have an asset which we always publish or check if CT is supported
    return isAsset
      ? hookEvents.assets
      : hookEvents.cts === '*' || hookEvents.cts.split(',').includes(contentTypeId);
  });
};

const getBuildHookIdFromSiteName = (siteName, parameters) => {
  const buildHookIndex = (parameters.siteNames || '').split(',').indexOf(siteName);
  // build hooks are ordered in the same way as siteName
  return buildHookIndex > -1 ? parameters.buildHookIds.split(',')[buildHookIndex] : null;
};

const fireBuildHook = async (buildHookId) => {
  const res = await fetch(`${BUILD_HOOKS_BASE_URL}/${buildHookId}`, { method: 'POST' });
  if (!res.ok) {
    throw new Error(`Netlify build hook responded with status ${res.status}`);
  }
};

const deleteBuildHook = async (siteId, hookId, accessToken) => {
  const res = await fetch(`${NETLIFY_API_BASE_URL}/sites/${siteId}/build_hooks/${hookId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  // a hook that is already gone is what we are after
  if (!res.ok && res.status !== 404) {
    throw new Error(`Netlify responded with status ${res.status} when removing a build hook`);
  }
};

// build hooks and site ids are ordered in the same way
const removeAllBuildHooks = async (parameters, accessToken) => {
  const siteIds = (parameters.siteIds || '').split(',');

  const results = await Promise.allSettled(
    parameters.buildHookIds.split(',').map((hookId, position) => {
      if (!hookId || !siteIds[position]) {
        return Promise.reject(new Error('Missing site for build hook'));
      }

      return deleteBuildHook(siteIds[position], hookId, accessToken);
    })
  );

  const failed = results.filter(({ status }) => status === 'rejected').length;

  return { removed: results.length - failed, failed };
};

const validateAppEvent = (body) => {
  if (!VALID_EVENT_TYPES.includes(body?.sys?.type)) {
    throw new Error('Unsupported entity type');
  }
};

const getEventDetails = (body) => ({
  contentTypeId: body?.sys?.contentType?.sys?.id || '',
  isAsset: ASSET_TYPES.includes(body?.sys?.type),
});

export {
  getBuildHookIdFromSiteName,
  validateParams,
  filterHookIdsFromCT,
  fireBuildHook,
  removeAllBuildHooks,
  validateAppEvent,
  getEventDetails,
};
