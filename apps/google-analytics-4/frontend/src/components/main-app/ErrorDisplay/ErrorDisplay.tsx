import { ReactNode } from 'react';
import Note from 'components/common/Note/Note';
import { ApiErrorType, ERROR_TYPE_MAP, isApiErrorType } from 'apis/apiTypes';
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
} from 'components/main-app/constants/noteMessages';
import { AppConfigPageHyperLink, SupportHyperLink } from './CommonErrorDisplays';

interface Props {
  error: Error;
}

const configPageLink = (message: string) => <AppConfigPageHyperLink bodyMsg={message} />;

// What to show for each known error type. Anything not listed gets the support message, so the
// raw text of an unexpected error is never shown.
const BODY_BY_ERROR_TYPE: Record<string, (error: ApiErrorType) => string | JSX.Element> = {
  [ERROR_TYPE_MAP.invalidProperty]: () => configPageLink(INVALID_ARGUMENT_MSG),
  [ERROR_TYPE_MAP.rejectedRequest]: () => configPageLink(REJECTED_REQUEST_MSG),
  [ERROR_TYPE_MAP.notConnected]: () => configPageLink(NOT_CONNECTED_MSG),
  [ERROR_TYPE_MAP.propertyAccessDenied]: () => configPageLink(PROPERTY_ACCESS_DENIED_MSG),
  [ERROR_TYPE_MAP.invalidServiceAccount]: () => configPageLink(INVALID_SERVICE_ACCOUNT),
  [ERROR_TYPE_MAP.invalidServiceAccountKey]: () => configPageLink(INVALID_SERVICE_ACCOUNT),
  [ERROR_TYPE_MAP.disabledDataApi]: () => PERMISSION_DENIED_MSG,
  [ERROR_TYPE_MAP.apiDisabled]: () => API_DISABLED_MSG,
  [ERROR_TYPE_MAP.quotaExceeded]: () => QUOTA_EXCEEDED_MSG,
  // written by the app function for the user, so it is safe to show as is
  [ERROR_TYPE_MAP.invalidDateRange]: (error) => error.message,
};

const ErrorDisplay = ({ error }: Props) => {
  const body = isApiErrorType(error) ? BODY_BY_ERROR_TYPE[error.errorType]?.(error) : undefined;

  return (
    <Note
      body={body ?? <SupportHyperLink bodyMsg={ANALYTICS_DATA_LOAD_ERROR_MSG} />}
      variant="warning"
    />
  );
};

export default ErrorDisplay;
