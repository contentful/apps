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

| Function | Purpose |
|----------|---------|
| `initiateOauth` | Returns the Google consent URL |
| `completeOauth` | Exchanges the `code` and `state` from the redirect |
| `checkOauthStatus` | Returns `{ connected }` |
| `disconnectOauth` | Revokes and forgets the connection |
| `listAccountSummaries` | Lists accounts and properties the connection can see |
| `runReport` | Runs a report for one property and page slug |

The frontend calls them through app actions defined in `frontend/contentful-app-manifest.json`.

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
```

Function specs stub `fetch` and `context.oauthSdk`; no Google credentials are needed.

### Available Scripts

Note: This project was bootstrapped with [Create Contentful App](https://github.com/contentful/create-contentful-app).

In the project directory, you can run:

#### `npm start`

Creates or updates your app definition in Contentful, and runs the app in development mode.
Open your app to view it in the browser.

The page will reload if you make edits.
You will also see any lint errors in the console.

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
