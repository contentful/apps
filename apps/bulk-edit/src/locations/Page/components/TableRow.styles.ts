import tokens from '@contentful/f36-tokens';
import { CELL_WIDTH, ESTIMATED_ROW_HEIGHT } from '../utils/constants';
import { stickyCell } from '../styles';

export const rowStyles = {
  // Every row is exactly this tall, which is the size the virtualizer assumes. Rows never wrap, so
  // the virtualizer never has to correct the scroll position while the user is scrolling.
  row: {
    height: `${ESTIMATED_ROW_HEIGHT}px`,
  },
  cell: {
    borderRight: `1px solid ${tokens.gray300}`,
    minWidth: `${CELL_WIDTH}px`,
  },
  displayNameCell: {
    ...stickyCell,
    borderLeft: `1px solid ${tokens.gray300}`,
    left: 0,
    // Fixed width, so the sticky status column (left: CELL_WIDTH) sits right next to it.
    width: `${CELL_WIDTH}px`,
    maxWidth: `${CELL_WIDTH}px`,
    whiteSpace: 'nowrap',
  },
  // Long titles stay on one line and end in an ellipsis; the full title shows on hover.
  displayNameLink: {
    maxWidth: '100%',
  },
  displayNameText: {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  statusCell: {
    ...stickyCell,
    left: CELL_WIDTH,
  },
} as const;
