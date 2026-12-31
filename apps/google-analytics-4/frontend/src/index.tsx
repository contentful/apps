import { handleOAuthCallback } from './oauthCallback';

// Keep this file free of other imports: Sentry and Segment initialize when `bootstrap` loads.
if (!handleOAuthCallback()) {
  import('./bootstrap').catch((error) => {
    console.error(error);
    const root = document.getElementById('root');
    if (root) root.textContent = 'Failed to load the app. Please reload.';
  });
}
