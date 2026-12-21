import { ACTION_IDS } from './api';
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
