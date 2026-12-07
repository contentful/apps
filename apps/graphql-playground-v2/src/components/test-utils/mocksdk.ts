import type { EditorAppSDK, FieldAppSDK, PageAppSDK, SidebarAppSDK } from '@contentful/app-sdk';
import { vi } from 'vitest';

export const mockSdk = {
  window: { startAutoResizer: vi.fn() },
  ids: {
    app: 'test-app',
    space: 'test-space',
  },
} as unknown as EditorAppSDK & FieldAppSDK & PageAppSDK & SidebarAppSDK;
