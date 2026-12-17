/* eslint-disable @typescript-eslint/no-non-null-assertion */
import React, { useEffect } from 'react';
import { useTypeformOAuth } from './hooks/useTypeformOAuth';
import { ConfigAppSDK } from '@contentful/app-sdk';
import { AppConfig } from './AppConfig';
import { styles } from './AppConfig/styles';
// @ts-ignore 2307
import logo from './AppConfig/config-screen-logo.svg';
import { Button, Paragraph, Heading, TextLink } from '@contentful/f36-components';

interface Props {
  sdk: ConfigAppSDK;
}

export default function AuthWrapper({ sdk }: Props) {
  const { connected, setConnected, checkStatus, executeOauth } = useTypeformOAuth(sdk);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  useEffect(() => {
    // AppConfig marks the app as ready once it has loaded when connected. While the status is
    // still unknown (null) the app is not ready, so Contentful keeps showing its own loader.
    if (connected === false) {
      sdk.app.setReady();
    }
  }, [connected, sdk]);

  if (connected === null) {
    return null;
  }

  if (connected) {
    return <AppConfig sdk={sdk} onDisconnected={() => setConnected(false)} />;
  } else {
    return (
      <div>
        <div>
          <div className={styles.background('#262627')}>
            <div className={styles.body}>
              <div className={styles.authConfig}>
                <>
                  <Heading>Connect to Typeform</Heading>
                  <Paragraph className={styles.aboutP}>
                    The{' '}
                    <TextLink
                      href="https://www.typeform.com/"
                      target="_blank"
                      rel="noopener noreferrer">
                      Typeform
                    </TextLink>{' '}
                    app allows you to reference your forms from Typeform without leaving Contentful.
                  </Paragraph>
                </>
                <Button onClick={executeOauth} isFullWidth variant="primary">
                  Sign in to Typeform
                </Button>
              </div>
            </div>
            <div className={styles.icon}>
              <img src={logo} alt="typeform logo" />
            </div>
          </div>
        </div>
      </div>
    );
  }
}
