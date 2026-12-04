import { format, formatDistanceToNow } from 'date-fns';

import {
  EVENT_TRIGGERED,
  EVENT_TRIGGER_FAILED,
  EVENT_BUILD_STARTED,
  EVENT_BUILD_READY,
  EVENT_BUILD_FAILED,
} from '../constants';

function createFormattedTimeString(date) {
  const d = new Date(date);

  return `${formatDistanceToNow(d)} ago at ${format(d, 'h:mm:ss a')}`;
}

export function messageToState(msg) {
  const formattedTime = createFormattedTimeString(msg.t);

  if (msg.event === EVENT_TRIGGERED) {
    let info = `Triggered ${formattedTime}.`;
    if (msg.userName) {
      info = `Triggered by ${msg.userName} ${formattedTime}.`;
    }

    return {
      status: 'Triggering...',
      busy: true,
      ok: true,
      info,
    };
  }

  if (msg.event === EVENT_TRIGGER_FAILED) {
    return {
      busy: false,
      ok: false,
      info: 'Try again! If the problem persists make sure the Netlify site still exists.',
    };
  }

  if (msg.event === EVENT_BUILD_STARTED) {
    return {
      status: 'Building...',
      busy: true,
      ok: true,
    };
  }

  if (msg.event === EVENT_BUILD_READY) {
    return {
      busy: false,
      ok: true,
      info: `Last built ${formattedTime}.`,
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
