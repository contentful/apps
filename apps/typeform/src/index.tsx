import React from 'react';
import { render } from 'react-dom';
import { init, locations, ConfigAppSDK, DialogAppSDK, FieldAppSDK } from '@contentful/app-sdk';
import Authentication from './Auth';
import { TypeFormField } from './Field/TypeFormField';
import { TypeformPreviewWidget } from './TypeFormWidget';
import './index.scss';
import { postOAuthResult } from './utils/oauthOrigins';

const oauthCallback = () => {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');

  if (code && state && window.opener) {
    postOAuthResult(window.opener, code, state);
    // Close popup window.
    window.close();
  }
};

console.log(window.location.search);
// OAuth callback handler - this runs when the OAuth popup redirects back to the app
if (window.location.search.includes('code=') && window.location.search.includes('state=')) {
  oauthCallback();
}

init((sdk) => {
  if (sdk.location.is(locations.LOCATION_APP_CONFIG)) {
    render(<Authentication sdk={sdk as ConfigAppSDK} />, document.getElementById('root'));
  } else if (sdk.location.is(locations.LOCATION_DIALOG)) {
    render(<TypeformPreviewWidget sdk={sdk as DialogAppSDK} />, document.getElementById('root'));
  } else if (sdk.location.is(locations.LOCATION_ENTRY_FIELD)) {
    render(
      <TypeFormField sdk={sdk as ConfigAppSDK & FieldAppSDK} />,
      document.getElementById('root')
    );
  }
});
