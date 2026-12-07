import React from 'react';
import Page from './Page';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { mockSdk } from './test-utils/mocksdk';

vi.mock('./GraphiqlView', () => ({
  GraphiqlView: () => <div>GraphiQL editor</div>,
}));

describe('Page component', () => {
  it('shows configuration help when there is no token', () => {
    const { getByText } = render(<Page sdk={mockSdk} />);

    expect(
      getByText(
        'To use GraphQL playground. Please define the CPA installation parameter in your app configuration.'
      )
    ).toBeInTheDocument();
  });

  it('renders the editor without sending a separate preview request', () => {
    const fetch = vi.spyOn(window, 'fetch');

    try {
      const { getByText } = render(
        <Page
          sdk={{
            ...mockSdk,
            hostnames: { ...mockSdk.hostnames, graphql: 'graphql.contentful.com' },
            parameters: { ...mockSdk.parameters, installation: { cpaToken: 'test-token' } },
          }}
        />
      );

      expect(getByText('GraphiQL editor')).toBeInTheDocument();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
});
