import React, { useEffect, useReducer } from 'react';
import { FieldAppSDK, ConfigAppSDK } from '@contentful/app-sdk';
import { Button, Select, Option, TextLink, Note, Tooltip } from '@contentful/f36-components';
import { useAutoResizer } from '@contentful/react-apps-toolkit';
import { TypeFormResponse, FormOption, InstallationParameters } from '../typings';
import { AuthState, useTypeformOAuth } from '../hooks/useTypeformOAuth';
import { styles } from './styles';
// @ts-ignore 2307
import logo from './typeform-icon.svg';
import { EditIcon, EntryIcon } from '@contentful/f36-icons';

interface Props {
  sdk: FieldAppSDK & ConfigAppSDK;
}

enum ACTION_TYPES {
  INIT = 'INIT',
  UPDATE_VALUE = 'UPDATE_VALUE',
  LOADING = 'LOADING',
  RESET = 'RESET',
  ERROR = 'ERROR',
}

const initialState = {
  error: false,
  value: '',
  selectedForm: {
    name: '',
    href: '',
    isPublic: true,
    id: '',
  } as FormOption,
  hasStaleData: false,
  forms: [] as FormOption[],
  loading: true,
};
const AUTH_ERROR_CODES = [401, 403];

const isStaleData = (value: string, forms: FormOption[]): boolean => {
  if (value) {
    if (forms.length === 0) {
      return true;
    } else {
      if (forms.find((form) => form.href === value)) {
        return false;
      } else {
        return true;
      }
    }
  } else {
    return false;
  }
};

const getSelectedForm = (value: string, forms: FormOption[]) => {
  return forms.find((form) => form.href === value) || initialState.selectedForm;
};

export function TypeFormField({ sdk }: Props) {
  const { selectedWorkspaceId } = sdk.parameters.installation as InstallationParameters;
  const [state, dispatch] = useReducer(reducer, initialState);
  const { loading, forms, value, hasStaleData, selectedForm, error } = state;
  const { authState, setAuthState, checkStatus, executeOauth } = useTypeformOAuth(sdk);

  function reducer(
    state = initialState,
    action: { type: string; payload?: any }
  ): typeof initialState {
    switch (action.type) {
      case ACTION_TYPES.INIT: {
        const { forms } = action.payload;
        const currentFieldValue = sdk.field.getValue();
        const hasStaleData = isStaleData(currentFieldValue, forms);
        return {
          ...state,
          value: currentFieldValue,
          selectedForm: getSelectedForm(currentFieldValue, forms),
          loading: false,
          forms,
          error: false,
          hasStaleData,
        };
      }
      case ACTION_TYPES.UPDATE_VALUE: {
        const { value, forms } = action.payload;
        let selectedForm = initialState.selectedForm;
        if (value) {
          sdk.field.setValue(value);
          selectedForm = (forms as FormOption[]).find((form) => form.href === value)!;
        } else {
          selectedForm = initialState.selectedForm;
          sdk.field.removeValue();
        }
        return { ...state, value, selectedForm, hasStaleData: false };
      }
      case ACTION_TYPES.RESET: {
        sdk.field.removeValue();
        return {
          ...state,
          loading: false,
          value: '',
          hasStaleData: false,
          selectedForm: initialState.selectedForm,
        };
      }
      case ACTION_TYPES.LOADING: {
        return { ...state, loading: true, error: false };
      }
      case ACTION_TYPES.ERROR: {
        return { ...state, loading: false, error: true };
      }
      default:
        return state;
    }
  }

  useEffect(() => {
    checkStatus();
    // Start auto resizer to adjust field height
    useAutoResizer()
  }, [checkStatus, sdk.window]);

  useEffect(() => {
    if (authState !== AuthState.Connected) {
      return;
    }

    const fetchForms = async () => {
      dispatch({ type: ACTION_TYPES.LOADING });

      try {
        const actionCall = await sdk.cma.appActionCall.createWithResponse(
          {
            appDefinitionId: sdk.ids.app!,
            appActionId: 'handleFormsAction',
          },
          { parameters: { workspaceId: selectedWorkspaceId } }
        );

        const { status, body } = JSON.parse(actionCall.response.body);

        if (AUTH_ERROR_CODES.includes(status)) {
          // clear everything in case the connection is no longer valid
          dispatch({ type: ACTION_TYPES.RESET });
          setAuthState(AuthState.Disconnected);
        } else {
          const result = body as TypeFormResponse;
          const normalizedForms = normalizeFormResponse(result);
          dispatch({
            type: ACTION_TYPES.INIT,
            payload: {
              forms: normalizedForms,
            },
          });
        }
      } catch (error) {
        dispatch({ type: ACTION_TYPES.ERROR });
      }
    };
    fetchForms();
  }, [authState, sdk, selectedWorkspaceId, setAuthState]);

  const onChange = (event: any) => {
    const value = event.currentTarget.value;
    dispatch({ type: ACTION_TYPES.UPDATE_VALUE, payload: { value, forms } });
  };

  const openDialog = async () => {
    await sdk.dialogs.openCurrentApp({
      width: 1000,
      parameters: {
        value,
      },
      title: 'Form Preview',
      shouldCloseOnEscapePress: true,
      shouldCloseOnOverlayClick: true,
    });
  };

  const normalizeFormResponse = (typeFormResponse: TypeFormResponse): FormOption[] => {
    return typeFormResponse.forms.items.map((form) => ({
      name: form.title,
      href: form._links.display,
      id: form.id,
      isPublic: form.settings.is_public,
    }));
  };

  if (authState === AuthState.Checking) {
    return null;
  }

  if (authState === AuthState.Disconnected) {
    return (
      <Button aria-label="typeform-auth" onClick={executeOauth}>
        Sign in to Typeform
      </Button>
    );
  }

  if (loading) {
    return null;
  }

  if (error) {
    return (
      <Note variant="negative">
        We could not fetch your typeforms. Please make sure you have selected a valid Typeform
        workspace and are logged in.
      </Note>
    );
  }

  const PreviewButton = (
    <div className={styles.previewButton(!selectedForm.isPublic)}>
      <TextLink onClick={openDialog} isDisabled={!selectedForm.isPublic}>
        <svg width="16" height="16" viewBox="0 0 24 24">
          <path d="M0 0h24v24H0z" fill="none" />
          <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" />
        </svg>
        Preview
      </TextLink>
    </div>
  );

  return (
    <React.Fragment>
      <div className={styles.field}>
        <img alt="TypeForm Logo" src={logo} className={styles.logo} />
        <Select onChange={onChange} value={value}>
          <Option key="" value="">
            {forms.length === 0 ? 'No forms available' : 'Choose a typeform'}
          </Option>
          {forms.map((form) => (
            <Option key={form.id} value={form.href}>
              {form.name}
            </Option>
          ))}
        </Select>
      </div>
      {value && !hasStaleData && (
        <div className={styles.actionButtons}>
          <TextLink
            href={`https://admin.typeform.com/form/${selectedForm.id}/create`}
            target="_blank"
            icon={<EditIcon />}
            rel="noopener noreferrer"
            className={styles.editButton}
            isDisabled={!value}>
            Edit
          </TextLink>
          {selectedForm.isPublic ? (
            PreviewButton
          ) : (
            <Tooltip
              as="span"
              content="You can not preview this typeform because it is private"
              placement="right">
              {PreviewButton}
            </Tooltip>
          )}
          <TextLink
            href={`https://admin.typeform.com/form/${selectedForm.id}/results`}
            target="_blank"
            icon={<EntryIcon />}
            rel="noopener noreferrer"
            className={styles.editButton}>
            Results
          </TextLink>
        </div>
      )}
      {hasStaleData && (
        <Note variant="negative">
          The typeform you have selected in Contentful no longer exists in your workspace.{' '}
          <TextLink onClick={() => dispatch({ type: ACTION_TYPES.RESET })}>Clear field</TextLink>.
        </Note>
      )}
    </React.Fragment>
  );
}
