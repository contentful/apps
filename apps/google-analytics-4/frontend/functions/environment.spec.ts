import { describe, expect, it } from 'vitest';

describe('functions test environment', () => {
  it('runs in node, not jsdom', () => {
    expect(typeof window).toBe('undefined');
  });
});
