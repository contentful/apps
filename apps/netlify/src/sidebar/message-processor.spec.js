import { messageToState } from '../../src/sidebar/message-processor';

import { EVENT_BUILD_STARTED, EVENT_BUILD_FAILED } from '../../src/constants';

describe('message-processor', () => {
  describe('messageToState', () => {
    it('produces state for "build started" message', () => {
      const state = messageToState({
        event: EVENT_BUILD_STARTED,
      });

      expect(state).toEqual({
        status: 'Building...',
        busy: true,
        ok: true,
      });
    });

    it('produces state for "build failed" message', () => {
      const state = messageToState({
        event: EVENT_BUILD_FAILED,
        error: 'Something wrong happened.',
      });

      expect(state).toEqual({
        busy: false,
        ok: false,
        info: 'Something wrong happened.',
      });
    });
  });
});
