import React, { ChangeEvent, Component } from 'react';
import { ConfigAppSDK, OnConfigureHandlerReturn } from '@contentful/app-sdk';
import {
  Card,
  Form,
  FormControl,
  TextLink,
  Paragraph,
  Note,
  Tabs,
  TextInput,
} from '@contentful/f36-components';
import logoUrl from '../assets/logo.png';
import sidebarScreenshotUrl from '../assets/sidebar.png';

interface AppInstallationParameters {
  cpaToken?: string;
}

interface ConfigProps {
  sdk: ConfigAppSDK;
}

interface ConfigState {
  currentTab: string;
  cpaToken: string;
  hasSavedToken: boolean;
}

const TABS = [
  {
    id: 'configuration',
    label: 'Configuration',
    render: ({
      sdk,
      state,
      onInputChange,
    }: {
      sdk: ConfigAppSDK;
      state: ConfigState;
      onInputChange: (event: ChangeEvent<HTMLInputElement>) => void;
    }) => (
      <>
        <Paragraph>
          The GraphiQL Playground app enabled developers and content creators to write GraphiQL
          queries right next to their content.
        </Paragraph>
        <Form>
          <Paragraph style={{ marginTop: '1em' }}>
            <TextLink
              href={`https://${sdk.hostnames.webapp}/spaces/${sdk.ids.space}/api/keys`}
              target="_blank"
              rel="noopener">
              Create a new pair of API keys
            </TextLink>{' '}
            and save the Content Preview API token below:
          </Paragraph>
          <FormControl id="cpaToken" isRequired={!state.hasSavedToken}>
            <FormControl.Label>CPA token</FormControl.Label>
            <TextInput
              name="cpaToken"
              type="password"
              autoComplete="new-password"
              value={state.cpaToken}
              onChange={onInputChange}
            />
            {state.hasSavedToken && (
              <FormControl.HelpText>
                Leave this field blank to keep the saved token.
              </FormControl.HelpText>
            )}
          </FormControl>
          <Note>
            The CPA (Content Preview API) token allows you to also access preview data when using
            GraphiQL playground.
          </Note>
        </Form>
      </>
    ),
  },
  {
    id: 'sidebar-config',
    label: 'Sidebar',
    render: () => (
      <>
        <Paragraph>
          To enable GraphiQL playground in the content entry sidebar head over to the content model
          section and select the GraphiQL Playground widget. It will be available only if you
          configure and install the application correctly.
        </Paragraph>
        <img
          src={sidebarScreenshotUrl}
          alt="Screenshot of the sidebar configuration of a content type"
        />
        <Note style={{ marginTop: '1em' }}>
          You can learn more about the sidebar location{' '}
          <TextLink
            href="https://www.contentful.com/developers/docs/extensibility/app-framework/locations/#entry-sidebar"
            target="blank"
            rel="noopener">
            in the documentation
          </TextLink>
          .
        </Note>
      </>
    ),
  },
  {
    id: 'feedback',
    label: 'Feedback',
    render: () => (
      <>
        <Paragraph>
          If you have any feedback don't hesitate to{' '}
          <TextLink href="https://github.com/contentful/apps" target="_blank" rel="noopener">
            open an issue on GitHub
          </TextLink>
          . We're open for contributions, too. 🙈
        </Paragraph>
      </>
    ),
  },
];

export default class Config extends Component<ConfigProps, ConfigState> {
  state: ConfigState = { currentTab: 'configuration', cpaToken: '', hasSavedToken: false };

  async componentDidMount() {
    const { app, notifier } = this.props.sdk;

    app.onConfigure(this.onConfigure);
    app.onConfigurationCompleted((error) => {
      if (!error) {
        this.setState({ cpaToken: '', hasSavedToken: true });
      }
    });

    try {
      const parameters = await app.getParameters<AppInstallationParameters>();
      this.setState({ hasSavedToken: Boolean(parameters?.cpaToken) });
    } catch {
      notifier.error('Unable to read the GraphiQL configuration.');
    } finally {
      await app.setReady();
    }
  }

  onConfigure = async (): Promise<OnConfigureHandlerReturn> => {
    const { app, notifier } = this.props.sdk;

    try {
      const replacementToken = this.state.cpaToken.trim();
      const parameters = replacementToken
        ? { cpaToken: replacementToken }
        : await app.getParameters<AppInstallationParameters>();

      if (!parameters?.cpaToken) {
        notifier.error('Enter a Content Preview API token.');
        return false;
      }

      const currentState = await app.getCurrentState();
      return {
        parameters,
        targetState: {
          EditorInterface: currentState?.EditorInterface ?? {},
        },
      };
    } catch {
      notifier.error('Unable to prepare the GraphiQL configuration for saving.');
      return false;
    }
  };

  onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    this.setState({ cpaToken: event.target.value });
  };

  render() {
    const { currentTab } = this.state;

    return (
      <Card style={{ maxWidth: '38em', margin: '3em auto' }}>
        <img
          src={logoUrl}
          alt="GraphlQL Playground Logo"
          style={{ height: '5em', display: 'block' }}
        />
        <Tabs currentTab={currentTab} onTabChange={(id) => this.setState({ currentTab: id })}>
          <Tabs.List>
            {TABS.map(({ id, label }) => (
              <Tabs.Tab panelId={id} key={id}>
                {label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>

        {TABS.map(({ id, render }) => (
          <div
            key={id}
            style={{
              display: id === currentTab ? 'block' : 'none',
              padding: '1em',
            }}>
            {render({
              sdk: this.props.sdk,
              state: this.state,
              onInputChange: this.onInputChange,
            })}
          </div>
        ))}
      </Card>
    );
  }
}
