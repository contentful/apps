import ErrorDisplay from './ErrorDisplay';
import { render, screen } from '@testing-library/react';
import { mockSdk } from '../../../../test/mocks';
import {
  ANALYTICS_DATA_LOAD_ERROR_MSG,
  API_DISABLED_MSG,
  INVALID_ARGUMENT_MSG,
  INVALID_SERVICE_ACCOUNT,
  NOT_CONNECTED_MSG,
  PERMISSION_DENIED_MSG,
  PROPERTY_ACCESS_DENIED_MSG,
  QUOTA_EXCEEDED_MSG,
  REJECTED_REQUEST_MSG,
} from '../constants/noteMessages';
import { ApiError } from 'apis/api';

vi.mock('@contentful/react-apps-toolkit', () => ({
  useSDK: () => mockSdk,
}));

const { findByText, getByTestId } = screen;

describe('ErrorDisplay', () => {
  it('mounts with correct msg and hyperlink when error is of type InvalidProperty', async () => {
    const HYPER_LINK_COPY = 'app configuration page.';
    render(
      <ErrorDisplay
        error={
          new ApiError({
            details: '',
            message: '',
            status: 404,
            errorType: 'InvalidProperty',
          })
        }
      />
    );

    const warningMsg = await findByText(INVALID_ARGUMENT_MSG.replace(HYPER_LINK_COPY, '').trim());
    const hyperLink = getByTestId('cf-ui-text-link');

    expect(warningMsg).toBeVisible();
    expect(hyperLink).toBeVisible();
  });

  it('mounts with correct msg when error is of type DisabledDataApi', async () => {
    render(
      <ErrorDisplay
        error={
          new ApiError({
            details: '',
            message: '',
            status: 404,
            errorType: 'DisabledDataApi',
          })
        }
      />
    );

    const warningMsg = await findByText(PERMISSION_DENIED_MSG);

    expect(warningMsg).toBeVisible();
  });

  it('mounts with correct msg when error is of type FailedFetch', async () => {
    const HYPER_LINK_COPY = 'contact support.';
    render(
      <ErrorDisplay
        error={
          new ApiError({
            details: '',
            message: '',
            status: 404,
            errorType: 'FailedFetch',
          })
        }
      />
    );

    const warningMsg = await findByText(
      ANALYTICS_DATA_LOAD_ERROR_MSG.replace(HYPER_LINK_COPY, '').trim()
    );
    const hyperLink = getByTestId('cf-ui-text-link');

    expect(warningMsg).toBeVisible();
    expect(hyperLink).toBeVisible();
  });

  it('mounts with correct msg when error is of type InvalidServiceAccount', async () => {
    const HYPER_LINK_COPY = 'app configuration page.';
    render(
      <ErrorDisplay
        error={
          new ApiError({
            details: '',
            message: '',
            status: 404,
            errorType: 'InvalidServiceAccount',
          })
        }
      />
    );

    const warningMsg = await findByText(
      INVALID_SERVICE_ACCOUNT.replace(HYPER_LINK_COPY, '').trim()
    );
    const hyperLink = getByTestId('cf-ui-text-link');

    expect(warningMsg).toBeVisible();
    expect(hyperLink).toBeVisible();
  });

  it('mounts with correct msg when error is of type InvalidServiceAccountKey', async () => {
    const HYPER_LINK_COPY = 'app configuration page.';
    render(
      <ErrorDisplay
        error={
          new ApiError({
            details: '',
            message: '',
            status: 404,
            errorType: 'InvalidServiceAccountKey',
          })
        }
      />
    );

    const warningMsg = await findByText(
      INVALID_SERVICE_ACCOUNT.replace(HYPER_LINK_COPY, '').trim()
    );
    const hyperLink = getByTestId('cf-ui-text-link');

    expect(warningMsg).toBeVisible();
    expect(hyperLink).toBeVisible();
  });

  it.each([
    ['NotConnected', NOT_CONNECTED_MSG],
    ['PropertyAccessDenied', PROPERTY_ACCESS_DENIED_MSG],
    ['RejectedRequest', REJECTED_REQUEST_MSG],
  ])('mounts with the config page link for %s', async (errorType, message) => {
    const HYPER_LINK_COPY = 'app configuration page.';
    render(
      <ErrorDisplay error={new ApiError({ details: '', message: '', status: 401, errorType })} />
    );

    expect(await findByText(message.replace(HYPER_LINK_COPY, '').trim())).toBeVisible();
    expect(getByTestId('cf-ui-text-link')).toBeVisible();
  });

  it.each([
    ['ApiDisabled', API_DISABLED_MSG],
    ['QuotaExceeded', QUOTA_EXCEEDED_MSG],
  ])('mounts with its own message for %s', async (errorType, message) => {
    render(
      <ErrorDisplay error={new ApiError({ details: '', message: 'raw', status: 403, errorType })} />
    );

    expect(await findByText(message)).toBeVisible();
    expect(screen.queryByText('raw')).toBeNull();
  });

  it('shows the message of an invalid date range, which names the limit', async () => {
    const message = 'The date range is too large. Choose a range of 3700 days or fewer.';
    render(
      <ErrorDisplay
        error={new ApiError({ details: '', message, status: 400, errorType: 'InvalidDateRange' })}
      />
    );

    expect(await findByText(message)).toBeVisible();
  });

  it('gives every Google error its own message', () => {
    const messages = [
      NOT_CONNECTED_MSG,
      PROPERTY_ACCESS_DENIED_MSG,
      API_DISABLED_MSG,
      QUOTA_EXCEEDED_MSG,
      REJECTED_REQUEST_MSG,
    ];
    expect(new Set(messages).size).toBe(messages.length);
  });

  it('shows a user-facing support message for unhandled API errors', async () => {
    const HYPER_LINK_COPY = 'contact support.';
    const INTERNAL_ERR_MSG = 'Internal Server Error';
    render(
      <ErrorDisplay
        error={
          new ApiError({
            details: '',
            message: INTERNAL_ERR_MSG,
            status: 500,
            errorType: '',
          })
        }
      />
    );

    const warningMsg = await findByText(
      ANALYTICS_DATA_LOAD_ERROR_MSG.replace(HYPER_LINK_COPY, '').trim()
    );
    const hyperLink = getByTestId('cf-ui-text-link');

    expect(warningMsg).toBeVisible();
    expect(hyperLink).toBeVisible();
    expect(screen.queryByText(INTERNAL_ERR_MSG)).toBeNull();
  });

  it('shows a user-facing support message for unexpected errors', async () => {
    const HYPER_LINK_COPY = 'contact support.';
    const ERR_MSG = 'Request does not have a valid request signature.';
    render(<ErrorDisplay error={new Error(ERR_MSG)} />);

    const warningMsg = await findByText(
      ANALYTICS_DATA_LOAD_ERROR_MSG.replace(HYPER_LINK_COPY, '').trim()
    );
    const hyperLink = getByTestId('cf-ui-text-link');

    expect(warningMsg).toBeVisible();
    expect(hyperLink).toBeVisible();
    expect(screen.queryByText(ERR_MSG)).toBeNull();
  });
});
