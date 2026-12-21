import React from 'react';
import { render } from 'react-dom';
import { init, locations, ConfigAppSDK, DialogAppSDK, FieldAppSDK } from '@contentful/app-sdk';
import { SDKContext } from '@contentful/react-apps-toolkit';
import Authentication from './Auth';
import { TypeFormField } from './Field/TypeFormField';
import { TypeformPreviewWidget } from './TypeFormWidget';
import './index.scss';
import { postOAuthResult } from './utils/oauthOrigins';

const oauthCallback = () => {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const error = params.get('error');

  if ((code || error) && window.opener) {
    postOAuthResult(window.opener, { code, state, error });
    // Close popup window.
    window.close();
  }
};

oauthCallback();

init((sdk) => {
  if (sdk.location.is(locations.LOCATION_APP_CONFIG)) {
    render(<Authentication sdk={sdk as ConfigAppSDK} />, document.getElementById('root'));
  } else if (sdk.location.is(locations.LOCATION_DIALOG)) {
    render(<TypeformPreviewWidget sdk={sdk as DialogAppSDK} />, document.getElementById('root'));
  } else if (sdk.location.is(locations.LOCATION_ENTRY_FIELD)) {
    // useAutoResizer reads the SDK from this context
    render(
      <SDKContext.Provider value={{ sdk }}>
        <TypeFormField sdk={sdk as ConfigAppSDK & FieldAppSDK} />
      </SDKContext.Provider>,
      document.getElementById('root')
    );
  }
});
