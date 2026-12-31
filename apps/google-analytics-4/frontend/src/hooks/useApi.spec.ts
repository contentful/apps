import { render } from '@testing-library/react';
import React, { FunctionComponent } from 'react';
import { mockCma, mockSdk } from '../../test/mocks';
import { Api } from '../apis/api';
import { useApi } from './useApi';
import { vi } from 'vitest';

vi.mock('@contentful/react-apps-toolkit', () => ({
  useSDK: () => mockSdk,
  useCMA: () => mockCma,
}));

const testFn = vi.fn((val) => val);
const renderTestComponent = (componentFn: FunctionComponent) => {
  const TestComponent = componentFn;

  render(React.createElement(TestComponent));
};

describe('useApi', () => {
  it('provides an Api instance to children', () => {
    renderTestComponent(() => {
      const api = useApi();
      testFn(api);
      return null;
    });
    expect(testFn).toHaveBeenCalledWith(expect.any(Api));
  });

  it('throws a clear error when the app id is missing', () => {
    const original = mockSdk.ids.app;
    (mockSdk.ids as { app?: string }).app = undefined;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(() =>
        renderTestComponent(() => {
          useApi();
          return null;
        })
      ).toThrow(/app definition id/i);
    } finally {
      mockSdk.ids.app = original;
      vi.restoreAllMocks();
    }
  });
});
