import React from 'react';
import PropTypes from 'prop-types';
import { css } from '@emotion/css';

import tokens from '@contentful/f36-tokens';
import { Button, ValidationMessage } from '@contentful/f36-components';

import { messageToState } from './message-processor';

import { EVENT_BUILD_STARTED, EVENT_BUILD_FAILED, NETLIFY_BUILD_ACTION_ID } from '../constants';

const styles = {
  info: css({
    color: tokens.gray600,
    marginTop: tokens.spacingS,
    marginBottom: tokens.spacingM,
    fontSize: tokens.fontSizeS,
    fontWeight: tokens.fontWeightNormal,
  }),
  header: css({
    display: 'flex',
    marginBottom: tokens.spacingS,
  }),
};

export default class NeflifySidebarBuildButton extends React.Component {
  static propTypes = {
    site: PropTypes.object.isRequired,
    users: PropTypes.arrayOf(PropTypes.object.isRequired).isRequired,
    userId: PropTypes.string.isRequired,
    sdk: PropTypes.object.isRequired,
  };

  state = {};

  componentDidMount() {
    const { site } = this.props;

    if (!site.name || !site.netlifySiteId || !site.buildHookId) {
      this.setState({ misconfigured: true });
      return;
    }

    this.setState({ ready: true });
  }

  build = async () => {
    const { sdk, site } = this.props;

    this.setState({ ...messageToState({ event: EVENT_BUILD_STARTED, t: new Date() }) });

    try {
      const { response } = await sdk.cma.appActionCall.createWithResponse(
        { appDefinitionId: sdk.ids.app, appActionId: NETLIFY_BUILD_ACTION_ID },
        { parameters: { siteName: site.netlifySiteName } }
      );

      const { success, error } = JSON.parse(response.body);

      if (!success) {
        throw new Error(error);
      }

      // Without realtime updates nothing else will end the "busy" state.
      this.setState({ busy: false, ok: true, info: undefined, status: 'Build website' });
    } catch (error) {
      this.setState(
        messageToState({ event: EVENT_BUILD_FAILED, t: new Date(), error: error.message })
      );
      sdk.notifier.error(`Failed to trigger the Netlify build: ${error.message}`);
    }
  };

  render() {
    const { ready, busy, status, misconfigured, info, ok } = this.state;

    return (
      <div className={styles.body}>
        <Button
          variant="primary"
          isDisabled={!ready || busy}
          isLoading={busy}
          isFullWidth
          onClick={this.build}>
          {busy && status ? status : 'Build website'}
        </Button>
        {misconfigured && (
          <div className={styles.info}>
            <ValidationMessage>Check Netlify App configuration!</ValidationMessage>
          </div>
        )}
        {info && (
          <div className={styles.info}>
            {ok && info}
            {!ok && <ValidationMessage>{info}</ValidationMessage>}
          </div>
        )}
      </div>
    );
  }
}
