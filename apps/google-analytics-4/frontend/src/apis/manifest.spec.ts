import { ACTION_IDS } from './api';
import { ERROR_TYPE_MAP } from './apiTypes';
import { ERROR_TYPE_MAP as FUNCTION_ERROR_TYPE_MAP } from '../../functions/lib/errors';
import manifest from '../../contentful-app-manifest.json';

describe('app manifest', () => {
  const actionIds = manifest.actions.map((action) => action.id);

  it('declares every action the frontend calls', () => {
    Object.values(ACTION_IDS).forEach((id) => expect(actionIds).toContain(id));
  });

  it('points every action at a declared function', () => {
    const functionIds = manifest.functions.map((fn) => fn.id);
    manifest.actions.forEach((action) => expect(functionIds).toContain(action.functionId));
  });
});

describe('error types', () => {
  it('matches the functions error map', () => {
    Object.entries(FUNCTION_ERROR_TYPE_MAP).forEach(([key, value]) => {
      expect(ERROR_TYPE_MAP[key as keyof typeof ERROR_TYPE_MAP]).toBe(value);
    });
  });
});
