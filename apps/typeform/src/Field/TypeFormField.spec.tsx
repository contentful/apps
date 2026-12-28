import React from 'react';
import { configure, render, cleanup } from '@testing-library/react';
import { TypeFormField } from './TypeFormField';
import { typeforms } from '../__mocks__/typeforms';
import { sdk as mockSdk } from '../__mocks__/sdk';
import { SDKContext } from '@contentful/react-apps-toolkit';

configure({
  testIdAttribute: 'data-test-id',
});

const wrapper = ({ children }: { children?: React.ReactNode }) => (
  <SDKContext.Provider value={{ sdk: mockSdk }}>{children}</SDKContext.Provider>
);

const mockActions = (responses: Record<string, unknown>) => {
  mockSdk.cma.appActionCall.createWithResponse.mockImplementation(
    async ({ appActionId }: { appActionId: string }) => ({
      response: { body: JSON.stringify(responses[appActionId]) },
    })
  );
};

describe('TypeFormField', () => {
  it('should render successfully when the user is signed in', async () => {
    mockActions({
      checkStatusAction: { status: 200, body: { connected: true } },
      handleFormsAction: { status: 200, body: typeforms },
    });

    const component = render(<TypeFormField sdk={mockSdk} />, { wrapper });
    await component.findByText(/Choose a typeform/);
    expect(component.container).toMatchSnapshot();
  });

  it('should render the auth button when the user is not authenticated', async () => {
    mockActions({
      checkStatusAction: { status: 200, body: { connected: false } },
    });

    const component = render(<TypeFormField sdk={mockSdk} />, { wrapper });
    await component.findByLabelText('typeform-auth');
    expect(component.container).toMatchSnapshot();
  });

  it('should render the error screen if something goes wrong', async () => {
    mockActions({
      checkStatusAction: { status: 200, body: { connected: true } },
      handleFormsAction: { status: 500, body: { message: 'Some error' } },
    });

    const component = render(<TypeFormField sdk={mockSdk} />, { wrapper });
    await component.findByText(/^We could not fetch your typeforms/);
    expect(component.container).toMatchSnapshot();
  });
});
