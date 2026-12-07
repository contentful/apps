import React from 'react';
import Sidebar from './Sidebar';
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { mockSdk } from './test-utils/mocksdk';

describe('GraphiQL sidebar', () => {
  it('opens the editor without using installation parameters', () => {
    const entry = { id: 'current-entry' };
    const openCurrentApp = vi.fn().mockResolvedValue(undefined);
    const startAutoResizer = vi.fn();
    const stopAutoResizer = vi.fn();
    const { unmount } = render(
      <Sidebar
        sdk={{
          ...mockSdk,
          window: { ...mockSdk.window, startAutoResizer, stopAutoResizer },
          dialogs: { ...mockSdk.dialogs, openCurrentApp },
          entry: { ...mockSdk.entry, getSys: vi.fn().mockReturnValue(entry) },
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open GQL Playground' }));
    expect(openCurrentApp).toHaveBeenCalledWith(
      expect.objectContaining({ parameters: { entry: JSON.stringify(entry) } })
    );
    expect(startAutoResizer).toHaveBeenCalledOnce();
    unmount();
    expect(stopAutoResizer).toHaveBeenCalledOnce();
  });
});
