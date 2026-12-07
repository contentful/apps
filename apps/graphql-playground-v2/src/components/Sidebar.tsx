import React, { useEffect } from 'react';
import { Button, Paragraph } from '@contentful/f36-components';
import { SidebarAppSDK } from '@contentful/app-sdk';

interface SidebarProps {
  sdk: SidebarAppSDK;
}

const Sidebar = (props: SidebarProps) => {
  const { sdk } = props;
  useEffect(() => {
    sdk.window.startAutoResizer();
    return () => sdk.window.stopAutoResizer();
  }, [sdk]);

  const openGQLPlayground = () => {
    sdk.dialogs.openCurrentApp({
      width: 'fullWidth',
      minHeight: '800px',
      shouldCloseOnOverlayClick: true,
      shouldCloseOnEscapePress: true,
      parameters: {
        entry: JSON.stringify(sdk.entry.getSys()),
      },
    });
  };

  return (
    <Paragraph>
      <Button onClick={openGQLPlayground} style={{ width: '100%' }}>
        Open GQL Playground
      </Button>
    </Paragraph>
  );
};

export default Sidebar;
