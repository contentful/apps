import React from 'react';
import PropTypes from 'prop-types';
import { css } from '@emotion/css';

import tokens from '@contentful/f36-tokens';
import { Button, ValidationMessage } from '@contentful/f36-components';

import { normalizeMessage, isOutOfOrder, isDuplicate, messageToState } from './message-processor';

import { EVENT_TRIGGERED, EVENT_TRIGGER_FAILED } from '../constants';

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
  };

  state = {};

  componentDidMount() {}

  componentWillUnmount() {
    if (this.pubsub) {
      this.pubsub.stop();
    }
  }

  build = async () => {
    const { buildHookId } = this.props.site;
    const buildHookUrl = `https://api.netlify.com/build_hooks/${buildHookId}`;
    const res = await fetch(buildHookUrl, { method: 'POST' });
  };

  render() {
    const { ready, busy, status, misconfigured, info, ok, staleBuildDetected } = this.state;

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
        {staleBuildDetected && (
          <div className={styles.info}>
            <ValidationMessage>
              Contentful lost connection to update the build status. Verify that your last build
              completed successfully in the Netlify app.
            </ValidationMessage>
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
