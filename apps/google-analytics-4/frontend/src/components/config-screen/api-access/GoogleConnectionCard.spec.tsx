import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import GoogleConnectionCard from './GoogleConnectionCard';

const renderCard = (props: Partial<React.ComponentProps<typeof GoogleConnectionCard>> = {}) => {
  const onConnect = vi.fn();
  const onDisconnect = vi.fn();
  render(
    <GoogleConnectionCard
      isAppInstalled
      isConnected={false}
      isBusy={false}
      hasLegacyServiceAccount={false}
      onConnect={onConnect}
      onDisconnect={onDisconnect}
      {...props}
    />
  );
  return { onConnect, onDisconnect };
};

describe('GoogleConnectionCard', () => {
  it('asks to save first when the app is not installed', () => {
    renderCard({ isAppInstalled: false, isConnected: undefined });
    expect(screen.getByText(/Save to install the app/)).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows a loading state while the status is unknown', () => {
    renderCard({ isConnected: undefined });
    expect(screen.getByText(/Checking your Google connection/)).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers Connect when disconnected', async () => {
    const { onConnect } = renderCard();
    await userEvent.click(screen.getByRole('button', { name: 'Connect with Google' }));
    expect(onConnect).toHaveBeenCalled();
    expect(screen.queryByText(/service account key before/)).toBeNull();
  });

  it('shows the reconnect note for a legacy service account install', () => {
    renderCard({ hasLegacyServiceAccount: true });
    expect(screen.getByText(/service account key before/)).toBeVisible();
  });

  it('offers Disconnect when connected', async () => {
    const { onDisconnect } = renderCard({ isConnected: true });
    expect(screen.getByText('Connected to Google')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(onDisconnect).toHaveBeenCalled();
  });

  it('disables the button while busy', () => {
    renderCard({ isBusy: true });
    expect(screen.getByRole('button')).toBeDisabled();
  });
});
