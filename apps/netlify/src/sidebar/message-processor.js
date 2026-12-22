import { EVENT_BUILD_STARTED, EVENT_BUILD_FAILED } from '../constants';

export function messageToState(msg) {
  if (msg.event === EVENT_BUILD_STARTED) {
    return {
      status: 'Building...',
      busy: true,
      ok: true,
    };
  }

  if (msg.event === EVENT_BUILD_FAILED) {
    return {
      busy: false,
      ok: false,
      info: msg.error || 'Unknown error. Try again!',
    };
  }

  return {};
}
