# Google Analytics 4

Contentful Marketplace App that displays real-time page-based analytics data from your organization’s Google Analytics 4 properties alongside relevant content entries.

## Requirements

- [Google Analytics 4](https://developers.google.com/analytics/devguides/collection/ga4) (Note: Google's deprecated Universal Analytics is not supported in the Google Analytics 4 app)

## Installation and Usage

See the [Google Analytics 4 App Marketplace listing](https://contentful.com/marketplace/app/google-analytics-4) for information about how to install and use the app. Also view the two help center documentation resources below for additional information:

- [Google Analytics 4 App Guide](https://www.contentful.com/help/google-analytics-4-app/)

For reviewer-specific setup and validation steps for this branch, see [VALIDATION.md](./VALIDATION.md).

## Technical Overview

### General

- The Google Analytics 4 App is built on top of Contentful's [app framework](https://www.contentful.com/developers/docs/extensibility/app-framework/)
- The app itself is a React application that provides a Sidebar widget and App Config widget, used within Contentful's app framework

### Authorization

- The app connects to Google with OAuth 2.0 (read-only `analytics.readonly` scope)
- A space admin connects one Google account on the app configuration page; everyone using the app reads data through that connection
- Tokens are stored and refreshed by Contentful. The app never sees refresh tokens or client secrets

### Google Analytics Data

- Account and property lists come from the [Analytics Admin API](https://developers.google.com/analytics/devguides/config/admin/v1/rest) (`v1beta`)
- Reports come from the [Analytics Data API](https://developers.google.com/analytics/devguides/reporting/data/v1) (`v1beta`)
- Both are called with `fetch` from [App Functions](https://www.contentful.com/developers/docs/extensibility/app-framework/functions/)

### Backend

| Function               | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `initiateOauth`        | Returns the Google consent URL                       |
| `completeOauth`        | Exchanges the `code` and `state` from the redirect   |
| `checkOauthStatus`     | Returns `{ connected }`                              |
| `disconnectOauth`      | Revokes and forgets the connection                   |
| `listAccountSummaries` | Lists accounts and properties the connection can see |
| `runReport`            | Runs a report for one property and page slug         |

The frontend calls them through app actions defined in `frontend/contentful-app-manifest.json`.

### OAuth setup

Uses the App Functions OAuth SDK (`context.oauthSdk`). Contentful stores the client secret and the tokens; the app never sees them.

```mermaid
sequenceDiagram
  participant App as App iframe
  participant Fn as App Function
  participant G as Google
  participant CB as Callback host (ctfapps.net)
  App->>Fn: initiateOauth
  Fn-->>App: authorize URL
  App->>G: popup
  G->>CB: redirect with code and state
  CB->>App: postMessage to the exact app origin
  App->>Fn: completeOauth (Functions API exchanges and stores tokens)
```

| Target       | App Definition           | App iframe origin                                           | Redirect URI                                               |
| ------------ | ------------------------ | ----------------------------------------------------------- | ---------------------------------------------------------- |
| `dev`        | `5eHTUt9pILTGjYk3VFE9ta` | `http://localhost:3000`                                     | `https://google-analytics-4-v2-dev.ctfapps.net/index.html` |
| `test`       | `42yub8HtSmIclUlVBHpHHP` | `https://84c837a7-6d31-403f-a636-f0a8d5b68651.ctfcloud.net` | `https://google-analytics-4-v2-dev.ctfapps.net/index.html` |
| `production` | `5DlxOS0KvGS1Wk362xgvbN` | `https://b922ef2b-607e-4411-9386-597b9fac89a7.ctfcloud.net` | `https://google-analytics-4-v2.ctfapps.net/index.html`     |

Each target needs, outside this repository:

| Piece                                                                            | Where                                                                                         |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Callback hosts `google-analytics-4-v2(-dev)`                                     | Contentful static app hosting (CloudFront in front of S3 `/apps/google-analytics-4-v2(-dev)`) |
| CloudFront IDs `GA4_V2_DEV_CLOUDFRONT_DIST_ID`, `GA4_V2_PROD_CLOUDFRONT_DIST_ID` | CircleCI environment, for the post-deploy invalidation steps                                  |
| Google Web client with the redirect URI above and scope `analytics.readonly`     | Google Cloud console (non-prod client for `dev` and `test`)                                   |
| App Definition enabled for the OAuth SDK                                         | Contentful platform team                                                                      |
| Provider config                                                                  | `npm run oauth-config -- <target>` to plan, then `--apply`                                    |

Write the provider config from `frontend/`:

```bash
export CONTENTFUL_ACCESS_TOKEN=...      # personal access token, from a password manager
npm run oauth-config -- dev             # GET and diff; writes nothing
export GOOGLE_OAUTH_CLIENT_SECRET=...   # only needed on the first write or a token URL change
npm run oauth-config -- dev --apply
```

Put the Google client ID in `frontend/oauth-provider-config.json`. Never commit the client secret.

## Local Development

To develop this app locally, there are a few prerequisites you will want to have in place:

- A Google Analytics 4 property in an active Google Analytics 4 account. You will also need to have the Google Analytics 4 property gathering data on a public website somewhere in order to generate metrics you can use to display and test
- A Contentful organization and space
- A development definition of the app itself

### Frontend

The frontend lives in the `frontend/` folder.

To install or update the app locally:

```sh
npm i
```

To run the tests (in watch mode):

```sh
npm test
```

To run the tests in CI (no watch):

```sh
npm run test:ci
```

### Functions

The functions live in `frontend/functions/`.

```sh
cd frontend
npm run test:functions   # function specs (node)
npm run build            # frontend + function type check + bundles in build/functions
npm run upsert-actions   # needs CONTENTFUL_ORG_ID, CONTENTFUL_APP_DEF_ID, CONTENTFUL_ACCESS_TOKEN
npm run invoke -- checkOauthStatusAction   # calls a deployed action; also needs CONTENTFUL_SPACE_ID
```

Function specs stub `fetch` and `context.oauthSdk`; no Google credentials are needed.

`npm run invoke -- <actionId> [name=value ...]` calls a deployed action in a space where the app is installed and prints the response.
It exits non-zero when the function returns `{ errors }`.
Action ids are in `contentful-app-manifest.json`, for example:

```sh
npm run invoke -- listAccountSummariesAction
npm run invoke -- runReportAction slug=/blog/my-post startDate=7daysAgo endDate=today
```

`disconnectOauthAction` revokes the space's Google connection.

### Available Scripts

Note: This project was bootstrapped with [Create Contentful App](https://github.com/contentful/create-contentful-app).

In the project directory, you can run:

#### `npm start`

Serves the frontend with Vite on `http://localhost:3000`.
Set that URL as the frontend of a development app definition to load it in Contentful.
The page reloads when you make edits.

App functions do not run locally.
The local frontend calls the functions deployed to that definition, so deploy them first (see [Functions](#functions)).

#### `npm run build`

Builds the app for production to the `build` folder.
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.
Your app is ready to be deployed!

#### `npm run upload`

Uploads the build folder to Contentful and creates a bundle that is automatically activated.
The command guides you through the deployment process and asks for all required arguments.
Read [here](https://www.contentful.com/developers/docs/extensibility/app-framework/create-contentful-app/#deploy-with-contentful) for more information about the deployment process.

#### `npm run upload-ci`

Similar to `npm run upload` it will upload your app to contentful and activate it. The only difference is  
that with this command all required arguments are read from the environment variables, for example when you add
the upload command to your CI pipeline.

For this command to work, the following environment variables must be set:

- `CONTENTFUL_ORG_ID` - The ID of your organization
- `CONTENTFUL_APP_DEF_ID` - The ID of the app to which to add the bundle
- `CONTENTFUL_ACCESS_TOKEN` - A personal [access token](https://www.contentful.com/developers/docs/references/content-management-api/#/reference/personal-access-tokens)
