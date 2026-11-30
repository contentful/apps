import uniqBy from 'lodash.uniqby';

import * as NetlifyClient from './netlify-client';

export async function install({ config, accessToken }) {
  config = prepareConfig(config);

  // Create build hooks for all sites.
  const buildHookPromises = config.sites.map((siteConfig) => {
    return NetlifyClient.createBuildHook(siteConfig.netlifySiteId, accessToken);
  });

  const buildHooks = await Promise.all(buildHookPromises);

  const updatedConfig = {
    sites: config.sites.map((siteConfig, i) => {
      return { ...siteConfig, buildHookId: buildHooks[i].id };
    }),
  };

  return updatedConfig;
}

export async function update({ config, accessToken }) {
  config = prepareConfig(config);

  // Remove existing hooks.
  await removeExistingHooks({ config, accessToken });

  // Remove references to removed hooks from configuration.
  const updatedConfig = {
    sites: config.sites.map((siteConfig) => {
      return { ...siteConfig, buildHookId: undefined };
    }),
  };

  // Proceed as in the installation step.
  return install({ config: updatedConfig, accessToken });
}

function prepareConfig(config = {}) {
  const sites = (config.sites || []).map((siteConfig) => {
    return { ...siteConfig, name: (siteConfig.name || '').trim() };
  });

  const netlifyHookIds = [...(config.netlifyHookIds || [])];

  validateSiteConfigs(sites);

  return { sites, netlifyHookIds };
}

function validateSiteConfigs(siteConfigs) {
  // At least one site needs to be configured.
  if (siteConfigs.length < 1) {
    throw makeError('Provide at least one site configuration.');
  }

  // Find all site configurations with incomplete information.
  const incomplete = siteConfigs.filter((siteConfig) => {
    return !siteConfig.netlifySiteId || siteConfig.name.length < 1;
  });

  if (incomplete.length > 0) {
    throw makeError('Pick a Netlify site and provide a name for all configurations.');
  }

  // Display names must be unique.
  const uniqueNames = uniqBy(siteConfigs, (config) => config.name);

  if (uniqueNames.length !== siteConfigs.length) {
    throw makeError('Display names must be unique.');
  }
}

function makeError(message) {
  const err = new Error(message);
  err.useMessage = true;
  return err;
}

async function removeExistingHooks({ config, accessToken }) {
  const siteConfigs = config.sites || [];
  const netlifyHookIds = config.netlifyHookIds || [];

  // ...remove build hooks for it and...
  const buildHookRemovalPromises = siteConfigs.map((siteConfig) => {
    const { netlifySiteId, buildHookId } = siteConfig;
    if (netlifySiteId && buildHookId) {
      return NetlifyClient.deleteBuildHook(netlifySiteId, buildHookId, accessToken);
    } else {
      return Promise.resolve();
    }
  });

  // ...remove Netlify hooks for it.
  const netlifyHookRemovalPromises = netlifyHookIds
    .filter((id) => typeof id === 'string' && id.length > 0)
    .map((id) => NetlifyClient.deleteNotificationHook(id, accessToken));

  const removalPromises = buildHookRemovalPromises.concat(netlifyHookRemovalPromises);

  try {
    await Promise.all(removalPromises);
  } catch (err) {
    // Failed removing some hooks. We can live with that.
  }
}
