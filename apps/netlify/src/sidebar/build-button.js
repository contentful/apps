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
    const { sdk } = this.props;

    this.setState({ ...messageToState({ event: EVENT_BUILD_STARTED }) });

    const { buildHookId } = this.props.site;
    const buildHookUrl = `https://api.netlify.com/build_hooks/${buildHookId}`;
    try {
      const res = await fetch(buildHookUrl, { method: 'POST' });

      if (!res.ok) {
        this.setState(
          messageToState({ event: EVENT_BUILD_FAILED, error: `Build could not be triggered` })
        );
        sdk.notifier.error('Failed to trigger the Netlify build');
        return;
      }

      sdk.notifier.success('Build triggered successfully');
      this.setState({ busy: false, ok: true, info: undefined, status: 'Build website' });
    } catch (error) {
      this.setState(
        messageToState({
          event: EVENT_BUILD_FAILED,
          error: `Build could not be triggered: ${error.message}`,
        })
      );
      sdk.notifier.error(`Failed to trigger the Netlify build:  ${error.message}`);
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
