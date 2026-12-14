import uniqBy from 'lodash.uniqby';

import * as NetlifyClient from './netlify-client';
import { NETLIFY_DELETE_BUILD_HOOKS_ACTION_ID } from '../constants';

const NETLIFY_HOOK_EVENTS = ['deploy_building', 'deploy_created', 'deploy_failed'];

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

export async function update({ config, accessToken, sdk }) {
  config = prepareConfig(config);

  // Remove existing hooks.
  await removeBuildHooks({ sdk, accessToken });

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

  validateSiteConfigs(sites);

  return { sites };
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

// The build hook ids are a secret installation parameter, so they are removed by an app action
async function removeBuildHooks({ sdk, accessToken }) {
  try {
    const { response } = await sdk.cma.appActionCall.createWithResponse(
      { appDefinitionId: sdk.ids.app, appActionId: NETLIFY_DELETE_BUILD_HOOKS_ACTION_ID },
      { parameters: { accessToken } }
    );

    const { success, error } = JSON.parse(response.body);

    if (!success) {
      throw new Error(error);
    }
  } catch (err) {
    // Failed removing some hooks. We can live with that.
    sdk.notifier.error(`Failed to remove the previous Netlify build hooks: ${err.message}`);
  }
}
