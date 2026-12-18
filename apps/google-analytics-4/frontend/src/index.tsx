import { handleOAuthCallback } from './oauthCallback';

// Keep this file free of other imports: Sentry and Segment initialize when `bootstrap` loads.
if (!handleOAuthCallback()) {
  import('./bootstrap');
}
