import { getSelectedRowRange } from '@/utils/selectedRows';

const setup = () => {
  document.body.innerHTML = `
    <p id="before">before</p>
    <table id="table">
      <thead><tr><td id="header">Header</td></tr></thead>
      <tbody>
        <tr><td id="spacer"></td></tr>
        ${[0, 1, 2, 3]
          .map((index) => `<tr data-index="${index}"><td id="cell-${index}">Row ${index}</td></tr>`)
          .join('')}
      </tbody>
    </table>
    <p id="after">after</p>`;
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  return { selection, table: document.getElementById('table') as HTMLTableElement };
};

const node = (id: string) =>
  document.getElementById(id)!.firstChild ?? document.getElementById(id)!;

const select = (selection: Selection, anchorId: string, focusId: string) => {
  const focusNode = node(focusId);
  selection.setBaseAndExtent(
    node(anchorId),
    0,
    focusNode,
    focusNode.nodeType === Node.TEXT_NODE ? 1 : 0
  );
};

describe('getSelectedRowRange', () => {
  it('returns the anchor and focus rows of a selection inside the table', () => {
    const { selection, table } = setup();
    select(selection, 'cell-1', 'cell-3');
    expect(getSelectedRowRange(selection, table, 4, null)).toEqual({ anchor: 1, focus: 3 });
  });

  it('keeps the direction of a backwards selection', () => {
    const { selection, table } = setup();
    select(selection, 'cell-3', 'cell-1');
    expect(getSelectedRowRange(selection, table, 4, null)).toEqual({ anchor: 3, focus: 1 });
  });

  it('extends to the first row when the selection starts above the table', () => {
    const { selection, table } = setup();
    select(selection, 'before', 'cell-2');
    expect(getSelectedRowRange(selection, table, 4, null)).toEqual({ anchor: 0, focus: 2 });
  });

  it('extends to the last row when the selection ends below the table', () => {
    const { selection, table } = setup();
    select(selection, 'cell-1', 'after');
    expect(getSelectedRowRange(selection, table, 4, null)).toEqual({ anchor: 1, focus: 3 });
  });

  it('keeps the previous end while the focus is in a spacer or header row', () => {
    const { selection, table } = setup();
    select(selection, 'cell-1', 'spacer');
    expect(getSelectedRowRange(selection, table, 4, { anchor: 1, focus: 3 })).toEqual({
      anchor: 1,
      focus: 3,
    });
  });

  it('clamps stored rows to the current row count', () => {
    const { selection, table } = setup();
    select(selection, 'cell-1', 'spacer');
    expect(getSelectedRowRange(selection, table, 2, { anchor: 1, focus: 3 })).toEqual({
      anchor: 1,
      focus: 1,
    });
  });

  it('returns null for a collapsed or missing selection', () => {
    const { selection, table } = setup();
    expect(getSelectedRowRange(selection, table, 4, { anchor: 0, focus: 1 })).toBeNull();
    expect(getSelectedRowRange(null, table, 4, null)).toBeNull();
  });

  it('returns null for a selection entirely outside the table', () => {
    const { selection, table } = setup();
    select(selection, 'before', 'before');
    expect(getSelectedRowRange(selection, table, 4, null)).toBeNull();
  });

  it('returns null when an end has no row and there is no previous range', () => {
    const { selection, table } = setup();
    select(selection, 'header', 'cell-2');
    expect(getSelectedRowRange(selection, table, 4, null)).toBeNull();
  });

  it('returns every row for a select-all anchored on an ancestor of the table', () => {
    const { selection, table } = setup();
    selection.selectAllChildren(document.body);
    expect(getSelectedRowRange(selection, table, 4, null)).toEqual({ anchor: 0, focus: 3 });
  });

  it('returns every row for a selection that starts in the header and ends below the table', () => {
    const { selection, table } = setup();
    const range = document.createRange();
    range.setStartBefore(table);
    range.setEndAfter(document.getElementById('after')!);
    selection.addRange(range);
    expect(getSelectedRowRange(selection, table, 4, null)).toEqual({ anchor: 0, focus: 3 });
  });

  it('does not treat a selection of only the table contents minus the first row as covering', () => {
    const { selection, table } = setup();
    select(selection, 'cell-1', 'after');
    expect(getSelectedRowRange(selection, table, 4, null)).toEqual({ anchor: 1, focus: 3 });
  });

  it('returns null when there are no rows or no table', () => {
    const { selection, table } = setup();
    select(selection, 'cell-1', 'cell-3');
    expect(getSelectedRowRange(selection, table, 0, null)).toBeNull();
    expect(getSelectedRowRange(selection, null, 4, null)).toBeNull();
  });
});
