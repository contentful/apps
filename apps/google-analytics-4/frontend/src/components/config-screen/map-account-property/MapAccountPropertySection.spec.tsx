import { mockSdk, mockAccountSummaries } from '../../../../test/mocks';
import { render, screen } from '@testing-library/react';
import MapAccountPropertySection from './MapAccountPropertySection';
import { AccountsState } from 'components/config-screen/api-access/ApiAccessSection';
import { vi } from 'vitest';

vi.mock('@contentful/react-apps-toolkit', () => ({
  useSDK: () => mockSdk,
}));

const renderSection = (accounts: AccountsState, parameters = {}, originalPropertyId = '') =>
  render(
    <MapAccountPropertySection
      accounts={accounts}
      parameters={parameters}
      mergeSdkParameters={() => {}}
      originalPropertyId={originalPropertyId}
    />
  );

describe('Account Properties mapping section', () => {
  it('does not render the dropdown when the account has no properties', () => {
    renderSection({ status: 'ready', accounts: [] });

    expect(screen.getByText('Google Analytics 4 property')).toBeInTheDocument();
    expect(screen.queryByTestId('accountPropertyDropdown')).toBeNull();
  });

  it('renders the dropdown', () => {
    renderSection({ status: 'ready', accounts: mockAccountSummaries });

    expect(screen.getByTestId('accountPropertyDropdown')).toBeVisible();
  });

  it('does not flag a deletion on a fresh install with no saved property', () => {
    renderSection({ status: 'ready', accounts: mockAccountSummaries });

    expect(screen.queryByTestId('errorIcon')).toBeNull();
  });

  it('does not mutate or case-sort the accounts it is given', () => {
    const accounts = [
      { ...mockAccountSummaries[0], displayName: 'apple' },
      { ...mockAccountSummaries[0], account: 'accounts/2', displayName: 'Zed' },
    ];
    renderSection({ status: 'ready', accounts });

    expect(accounts.map((a) => a.displayName)).toEqual(['apple', 'Zed']);
    const labels = Array.from(document.querySelectorAll('optgroup')).map((g) => g.label);
    expect(labels[0]).toMatch(/^apple/);
  });

  it.each(['disconnected', 'error'] as const)(
    'does not claim the saved property is deleted when status is %s',
    (status) => {
      renderSection({ status }, { propertyId: 'properties/1' }, 'properties/1');

      expect(screen.queryByTestId('accountPropertyDropdown')).toBeNull();
      expect(screen.queryByTestId('errorIcon')).toBeNull();
      expect(screen.getByText(/Connect Google above/)).toBeInTheDocument();
    }
  );

  it('warns when the saved property is no longer listed', () => {
    renderSection(
      { status: 'ready', accounts: mockAccountSummaries },
      { propertyId: 'properties/gone' },
      'properties/gone'
    );

    expect(screen.getByTestId('errorIcon')).toBeInTheDocument();
  });
});
