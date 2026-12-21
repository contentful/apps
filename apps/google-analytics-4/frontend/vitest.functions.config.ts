import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['functions/**/*.spec.ts', 'scripts/**/*.spec.ts'],
  },
});
