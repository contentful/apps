# Agent Guide — typeform

## What This App Does
Integrates Typeform with Contentful. Lets editors embed Typeform surveys/forms in Contentful entries by selecting from their Typeform account's available forms.

## Archetype
**App Actions + Frontend** app (Contentful Functions + `contentful-app-manifest.json`). It used to be a Legacy Lambda + Frontend app; the Lambda has been removed.

## Structure

```
apps/typeform/
├── src/                          # React app (standard location pattern)
├── functions/                    # Contentful Functions (Typeform API proxy + OAuth)
│   └── helpers/                  # Shared constants and the OAuth SDK accessor
├── contentful-app-manifest.json  # Functions and the App Actions that invoke them
└── LICENSE
```

## Functions and App Actions

Each function is invoked by an App Action declared in the manifest. The frontend calls them with `sdk.cma.appActionCall.createWithResponse` and parses `response.body`.

| App Action | Function | Purpose |
|------------|----------|---------|
| `initiateOauthAction` | `initiateOauth` | Starts the OAuth flow, returns the authorization URL |
| `completeOauthAction` | `completeOauth` | Exchanges `code` + `state` for tokens |
| `checkStatusAction` | `checkStatus` | Tells whether the Typeform account is connected |
| `handleFormsAction` | `handleForms` | Lists the forms of a workspace (`workspaceId`) |
| `handleWorkspacesAction` | `handleWorkspaces` | Lists the user's workspaces |

## Sharp Edges & Invariants

- **OAuth flow:** the config screen / field opens a popup at the URL from `initiateOauthAction`. Typeform redirects the popup to the app origin with `?code=&state=`; `src/index.tsx` posts that to `window.opener` (same origin), and the opener calls `completeOauthAction`. The OAuth client configuration (client id/secret, URLs, scopes, redirect URI) lives on the app definition, not in this repo.
- **"Connected" state** comes from `checkStatusAction`, not from local state or expiry timers.
- **Function responses** use the `{ status, body }` shape where the old endpoint returned an HTTP status (`handleForms`, `handleWorkspaces`, `completeOauth`, `checkStatus`). The frontend treats 401/403 as "not connected" and shows the sign-in button again.
- **Stored value:** the field stores the form's display URL (`_links.display`), not the form ID. The frontend fetches the form list at render time through `handleFormsAction`.
- **Deploying:** functions run from the uploaded bundle. After changing anything in `functions/` or the manifest you need `npm run build:functions`, `npm run upload`, and `npm run upsert-actions` for new or changed actions.
- Each function's `allowNetworks` in the manifest must list the hosts it calls (`https://api.typeform.com`).

## Never / Always

- **Never** store Typeform OAuth tokens in installation parameters, entry fields or `localStorage` — they stay with Contentful's `oauthSdk`.
- **Never** call the Typeform API from the frontend — go through an App Action.
- **Always** read the token through `oauthSdk.token()` inside the function that needs it.
