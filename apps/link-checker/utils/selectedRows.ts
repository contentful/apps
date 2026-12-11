export interface SelectedRowRange {
  anchor: number;
  focus: number;
}

function getRowIndex(node: Node, table: Element, rowCount: number): number | null {
  if (node.contains(table)) return null;

  if (table.contains(node)) {
    const element = node instanceof Element ? node : node.parentElement;
    const row = element?.closest('tr[data-index]');
    if (!row || !table.contains(row)) return null;
    return Math.min(Number(row.getAttribute('data-index')), rowCount - 1);
  }

  return table.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING ? 0 : rowCount - 1;
}

function rangeCoversElement(range: Range, element: Element): boolean {
  const elementRange = element.ownerDocument.createRange();
  elementRange.selectNodeContents(element);
  return (
    range.compareBoundaryPoints(Range.START_TO_START, elementRange) <= 0 &&
    range.compareBoundaryPoints(Range.END_TO_END, elementRange) >= 0
  );
}

export function getSelectedRowRange(
  selection: Selection | null,
  table: Element | null,
  rowCount: number,
  previous: SelectedRowRange | null
): SelectedRowRange | null {
  if (!selection || selection.isCollapsed || !table || rowCount === 0) return null;

  const { anchorNode, focusNode } = selection;
  const range = selection.getRangeAt(0);
  if (!anchorNode || !focusNode || !range.intersectsNode(table)) return null;

  const lastRow = rowCount - 1;
  if (rangeCoversElement(range, table)) return { anchor: 0, focus: lastRow };

  const anchor =
    getRowIndex(anchorNode, table, rowCount) ??
    (previous ? Math.min(previous.anchor, lastRow) : null);
  const focus =
    getRowIndex(focusNode, table, rowCount) ??
    (previous ? Math.min(previous.focus, lastRow) : null);

  if (anchor === null || focus === null) return null;
  return { anchor, focus };
}
