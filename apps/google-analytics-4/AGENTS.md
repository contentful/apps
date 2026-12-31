# Agent Guide — google-analytics-4

## What This App Does
Displays Google Analytics 4 (GA4) metrics for Contentful content. Shows page-level performance data in the entry editor sidebar.

## Archetype
**App Actions + Frontend** app. The backend is Contentful App Functions in `frontend/functions/`.

## Structure

```
apps/google-analytics-4/
├── frontend/
│   ├── contentful-app-manifest.json   # functions + app actions
│   ├── oauth-provider-config.json     # Functions OAuth provider config per target (no secret)
│   ├── scripts/oauth-provider-config.cjs # plans or applies it through the CMA
│   ├── functions/                     # App Functions (node, bundled by build:functions)
│   │   ├── lib/                       # errors, oauth typing, Google REST client, report dates
│   │   └── *.ts                       # one file per function
│   └── src/                           # React app
│       ├── apis/api.ts                # calls app actions through the CMA client
│       ├── hooks/useGoogleOAuth.ts    # connect / disconnect popup flow
│       ├── oauthCallback.ts           # runs before app init on the OAuth redirect
│       ├── oauthOrigins.ts            # callback hosts and the app origins each may post to
│       └── ...
└── README.md
```

## Flow

```mermaid
flowchart LR
  UI[Frontend] -->|appActionCall| F[App Function]
  F -->|context.oauthSdk.token| P[Platform OAuth]
  F -->|Bearer token| G[Google Admin and Data REST APIs]
```

## Sharp Edges & Invariants

- **Functions return objects, not arrays.** `listAccountSummaries` returns `{ accountSummaries }`; `Api` unwraps it.
- **Errors are returned, not thrown.** Shape: `{ errors: { details, errorType, message, status } }`. `ERROR_TYPE_MAP` is duplicated in `functions/lib/errors.ts` and `src/apis/apiTypes.ts`; `src/apis/manifest.spec.ts` asserts they match.
- **Action ids** in `src/apis/api.ts` (`ACTION_IDS`) must match `contentful-app-manifest.json`; a spec asserts it. After adding an action, run `npm run upsert-actions`.
- **OAuth uses the platform `context.oauthSdk`.** It has no types in the toolkit; use the local `OAuthSDK` type in `functions/lib/oauth.ts`.
- **The OAuth redirect lands on a `ctfapps.net` callback host, not the app URL.** Google needs a stable redirect URI, and a hosted bundle URL changes with every upload. `deploy` and `deploy:test` sync the build to `google-analytics-4-v2.ctfapps.net` and `google-analytics-4-v2-dev.ctfapps.net` (`sync:callback:*`). `google-analytics-4.ctfapps.net` is the old Lambda's domain; don't reuse it.
- **Exact origins only.** The callback page posts `code` and `state` only to the app origins listed for its host in `src/oauthOrigins.ts`; `useGoogleOAuth` accepts only the callback origins and only from the popup it opened. A new App Definition needs its iframe origin (`https://<ID as UUID>.ctfcloud.net`) added there.
- **`src/index.tsx` stays free of heavy imports**: on a callback URL it posts and closes before Sentry or Segment load.
- **`initiateOauth` adds `access_type=offline` and `prompt=consent`.** Without them Google returns no refresh token. The SDK appends its own query to the stored `authorizeUrl`, so they can't go in the provider config.
- **`runReport` ignores any caller property.** It reads `propertyId` from `context.appInstallationParameters`, so one space cannot read another's data.
- **Reports use Google's own numbers.** Presets send relative dates (`7daysAgo`, `today`), so Google counts days in the property's time zone. The headline reads Google's `totals` row, which counts a returning user once. A range is at most 3700 days.
- **Disconnect asks for confirmation** in `ApiAccessSection` before it calls the function.
- **Never log `code`, `state`, tokens or Google response bodies.**
- **Never read or write `serviceAccountKeyId`** in installation parameters. Old installs still carry it; leaving it alone keeps a rollback to the previous release working.
- **Never call Google from the frontend.** All Google calls go through functions.
- Unlike `google-analytics` (GA3), this app uses current Forma 36 (`@contentful/f36-*`).

## Commands (in `frontend/`)

| Command | Purpose |
|---------|---------|
| `npm run build` | Frontend build, function type check, function bundles |
| `npm run test:ci` | Frontend specs, then function specs |
| `npm run test:functions` | Function specs only |
| `npm run upsert-actions` | Create or update app actions from the manifest (needs `CONTENTFUL_*` env vars). `deploy` and `deploy:test` run it after the upload |
| `npm run deploy:dev` | Upload the build to the development definition `5eHTUt9pILTGjYk3VFE9ta` and upsert its actions (needs `CONTENTFUL_ORG_ID`, `CONTENTFUL_ACCESS_TOKEN`) |
| `npm run oauth-config -- <dev\|test\|production> [--apply]` | Plan, or apply, the provider config from `oauth-provider-config.json` (needs a personal `CONTENTFUL_ACCESS_TOKEN`; `GOOGLE_OAUTH_CLIENT_SECRET` when a write must send it) |
| `npm run sync:callback:test` / `:prd` | Copy the build, without `functions/`, to the callback host (needs AWS and `STATIC_S3_BASE`). CircleCI invalidates CloudFront after deploy |

Frontend date specs need `TZ=UTC` on machines in other time zones.

## Never / Always

- **Never** commit tokens, client secrets or org, space or app definition ids.
- **Always** update the manifest, `ACTION_IDS` and the specs together.
