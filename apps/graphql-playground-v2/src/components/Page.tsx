import React from 'react';
import { PageAppSDK } from '@contentful/app-sdk';
import { css } from '@emotion/css';
import { GraphiqlView } from './GraphiqlView';
import { Card, Note } from '@contentful/f36-components';
import { Layout } from '@contentful/f36-layout';

interface PageProps {
  sdk: PageAppSDK<{ cpaToken?: string }>;
}

export const styles = {
  body: css({
    // emotion version mismatch between this app and F36 requires this override
    padding: '0 !important',
  }),
};

const Page = (props: PageProps) => {
  const { sdk } = props;
  const { parameters } = sdk;
  const cpaToken = parameters?.installation?.cpaToken;
  const spaceId = sdk.ids.space;
  const spaceEnvironment = sdk.ids.environment;
  const spaceEnvironmentAlias = sdk.ids.environmentAlias;

  return cpaToken ? (
    <Layout variant="fullscreen" offsetTop={0}>
      <Layout.Body className={styles.body}>
        <GraphiqlView
          spaceId={spaceId}
          environmentId={spaceEnvironmentAlias || spaceEnvironment}
          cpaToken={cpaToken}
          graphqlHost={sdk.hostnames.graphql}
        />
      </Layout.Body>
    </Layout>
  ) : (
    <Card style={{ margin: '1em' }}>
      <Note variant="warning">
        To use GraphQL playground. Please define the CPA installation parameter in your app
        configuration.
      </Note>
    </Card>
  );
};

export default Page;
