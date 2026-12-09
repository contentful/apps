import React from 'react';
import PropTypes from 'prop-types';
import { css } from '@emotion/css';

import tokens from '@contentful/f36-tokens';
import { Select, IconButton } from '@contentful/f36-components';
import { ExternalLinkIcon } from '@contentful/f36-icons';

import NeflifySidebarBuildButton from './build-button';

import { parametersToConfig } from '../config';

const styles = {
  previewContent: css({
    display: 'flex',
    alignContent: 'center',
  }),
  separator: css({
    marginTop: tokens.spacingS,
  }),
};

export default class NetlifySidebar extends React.Component {
  static propTypes = {
    sdk: PropTypes.object.isRequired,
  };

  constructor(props) {
    super(props);

    const { sites } = parametersToConfig(this.props.sdk.parameters.installation);

    this.state = {
      sites,
      selectedSiteIndex: 0,
    };
  }

  componentDidMount() {
    this.props.sdk.window.startAutoResizer();
  }

  selectSite = (e) => {
    this.setState({ selectedSiteIndex: parseInt(e.target.value, 10) });
  };

  render() {
    const { sites, selectedSiteIndex } = this.state;
    const selectedSite = sites[selectedSiteIndex];

    return (
      <>
        <Select onChange={this.selectSite}>
          {this.state.sites.map((site, idx) => (
            <Select.Option key={site.buildHookId} value={`${idx}`}>
              {site.name}
            </Select.Option>
          ))}
        </Select>
        <div className={styles.separator} />
        <NeflifySidebarBuildButton
          key={selectedSiteIndex}
          site={selectedSite}
          sdk={this.props.sdk}
        />
        <div className={styles.separator} />
        <IconButton
          as="a"
          icon={<ExternalLinkIcon />}
          href={selectedSite.netlifySiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          variant="secondary"
          isFullWidth>
          <div className={styles.previewContent}>Open site</div>
        </IconButton>
      </>
    );
  }
}
