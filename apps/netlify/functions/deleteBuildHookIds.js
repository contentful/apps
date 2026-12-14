import { removeAllBuildHooks, validateParams } from './lib/build-hook';

/**
 * Removes the Netlify build hooks stored in the app installation parameters
 *
 * @param {Object} event - Contains the Netlify access token used to remove the hooks.
 * @param {Object} context - Provides the app installation parameters
 * @returns {Object} `{ success: true }`; hooks that Netlify fails to remove are ignored
 */
export const handler = async (event, context) => {
  validateParams(context.appInstallationParameters);

  const accessToken = event.body?.accessToken;

  if (!accessToken) {
    throw new Error('Missing Netlify access token');
  }

  await removeAllBuildHooks(context.appInstallationParameters, accessToken);

  return { success: true };
};
