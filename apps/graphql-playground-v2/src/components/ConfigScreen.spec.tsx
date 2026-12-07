import React from 'react';
import type { ConfigAppSDK, OnConfigureHandler } from '@contentful/app-sdk';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ConfigScreen from './ConfigScreen';

async function renderConfiguration(parameters: { cpaToken?: string } | null) {
  const editorInterface = { article: { sidebar: { position: 1 } } };
  const app = {
    getParameters: vi.fn().mockResolvedValue(parameters),
    getCurrentState: vi.fn().mockResolvedValue({ EditorInterface: editorInterface }),
    onConfigure: vi.fn<Parameters<ConfigAppSDK['app']['onConfigure']>, void>(),
    onConfigurationCompleted: vi.fn<
      Parameters<ConfigAppSDK['app']['onConfigurationCompleted']>,
      void
    >(),
    setReady: vi.fn().mockResolvedValue(undefined),
  };
  const notifier = { error: vi.fn() };
  const sdk = {
    app,
    notifier,
    ids: { space: 'test-space' },
    hostnames: { webapp: 'app.contentful.com' },
  } as unknown as ConfigAppSDK;

  await act(async () => {
    render(<ConfigScreen sdk={sdk} />);
  });

  expect(app.setReady).toHaveBeenCalledOnce();
  const configure: OnConfigureHandler = app.onConfigure.mock.calls[0][0];
  const complete = app.onConfigurationCompleted.mock.calls[0][0];
  const input = screen.getByLabelText(/CPA token/) as HTMLInputElement;
  return { configure, complete, editorInterface, input, notifier };
}

describe('GraphiQL token configuration', () => {
  it.each(['saved-token', '***********'])(
    'keeps an existing token when the password field is blank',
    async (storedValue) => {
      const { configure, editorInterface, input } = await renderConfiguration({
        cpaToken: storedValue,
      });

      expect(input.type).toBe('password');
      expect(input.value).toBe('');
      await expect(configure()).resolves.toEqual({
        parameters: { cpaToken: storedValue },
        targetState: { EditorInterface: editorInterface },
      });
    }
  );

  it('requires a token on a fresh installation', async () => {
    const { configure, notifier } = await renderConfiguration(null);

    await expect(configure()).resolves.toBe(false);
    expect(notifier.error).toHaveBeenCalledWith('Enter a Content Preview API token.');
  });

  it('saves a replacement and clears the field when the save succeeds', async () => {
    const { complete, configure, input } = await renderConfiguration({ cpaToken: '***********' });

    fireEvent.change(input, { target: { value: 'replacement-token' } });
    await expect(configure()).resolves.toMatchObject({
      parameters: { cpaToken: 'replacement-token' },
    });

    act(() => complete(null));
    expect(input.value).toBe('');
  });
});
