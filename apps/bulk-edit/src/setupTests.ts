// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom/vitest';
import { afterAll } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

configure({
  testIdAttribute: 'data-test-id',
});

// The f36 Modal closes with react-modal's `closeTimeoutMS: 200`, so unmounting an open modal removes
// its portal on a 200ms timer. Wait for that timer before the test file's jsdom environment is torn
// down; otherwise it fires without a `document` and Vitest fails the run with an unhandled error.
const MODAL_CLOSE_TIMEOUT_MS = 200;

afterAll(async () => {
  cleanup();
  await new Promise((resolve) => setTimeout(resolve, MODAL_CLOSE_TIMEOUT_MS + 50));
});
