import { messageToState } from '../../src/sidebar/message-processor';

import {
  EVENT_TRIGGERED,
  EVENT_TRIGGER_FAILED,
  EVENT_BUILD_STARTED,
  EVENT_BUILD_FAILED,
  EVENT_BUILD_READY,
} from '../../src/constants';

describe('message-processor', () => {
  describe('messageToState', () => {
    const t = 1564064762154;

    it('produces state for "triggered" message', () => {
      const state = messageToState({
        t,
        event: EVENT_TRIGGERED,
      });

      expect(state).toEqual({
        busy: true,
        info: expect.stringMatching(/at 2:26:02 PM.$/),
        ok: true,
        status: 'Triggering...',
      });
    });

    it('produces state for "triggered" message including the user name', () => {
      const state = messageToState({
        t,
        event: EVENT_TRIGGERED,
        userName: 'Jakub',
      });

      expect(state).toEqual({
        busy: true,
        info: expect.stringMatching(/by Jakub.+at 2:26:02 PM.$/),
        ok: true,
        status: 'Triggering...',
      });
    });

    it('produces state for "tiggering failed" message', () => {
      const state = messageToState({
        t,
        event: EVENT_TRIGGER_FAILED,
      });

      expect(state).toEqual({
        busy: false,
        ok: false,
        info: 'Try again! If the problem persists make sure the Netlify site still exists.',
      });
    });

    it('produces state for "build started" message', () => {
      const state = messageToState({
        t,
        event: EVENT_BUILD_STARTED,
      });

      expect(state).toEqual({
        status: 'Building...',
        busy: true,
        ok: true,
      });
    });

    it('produces state for "build ready" message', () => {
      const state = messageToState({
        t,
        event: EVENT_BUILD_READY,
      });

      expect(state).toEqual({
        busy: false,
        ok: true,
        info: expect.stringMatching(/Last built.+at 2:26:02 PM.$/),
      });
    });

    it('produces state for "build failed" message', () => {
      const state = messageToState({
        t,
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
