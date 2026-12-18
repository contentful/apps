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
│   ├── functions/                     # App Functions (node, bundled by build:functions)
│   │   ├── lib/                       # errors, oauth typing, Google REST client, report dates
│   │   └── *.ts                       # one file per function
│   └── src/                           # React app
│       ├── apis/api.ts                # calls app actions through the CMA client
│       ├── hooks/useGoogleOAuth.ts    # connect / disconnect popup flow
│       ├── oauthCallback.ts           # runs before app init on the OAuth redirect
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
- **The OAuth redirect lands on the app URL.** `src/index.tsx` must stay free of heavy imports: on a callback URL it posts `code` and `state` to the opener and closes, before Sentry or Segment load.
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
| `npm run upsert-actions` | Create or update app actions from the manifest (needs `CONTENTFUL_*` env vars) |

Frontend date specs need `TZ=UTC` on machines in other time zones.

## Never / Always

- **Never** commit tokens, client secrets or org, space or app definition ids.
- **Always** update the manifest, `ACTION_IDS` and the specs together.
