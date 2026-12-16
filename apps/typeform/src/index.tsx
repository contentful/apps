import React from 'react';
import { render } from 'react-dom';
import { init, locations, ConfigAppSDK, DialogAppSDK, FieldAppSDK } from '@contentful/app-sdk';
import Authentication from './Auth';
import { TypeFormField } from './Field/TypeFormField';
import { TypeformPreviewWidget } from './TypeFormWidget';
import './index.scss';

const oauthCallback = () => {
  const params = new URLSearchParams(window.location.search);

  if (window.opener) {
    console.log('Sending OAuth completion message to parent window');
    window.opener.postMessage(
      {
        type: 'oauth:complete',
        code: params.get('code'),
        state: params.get('state'),
      },
      window.location.origin
    );
    // Close the popup window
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
