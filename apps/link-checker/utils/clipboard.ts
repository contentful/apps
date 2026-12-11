export function toTabSeparated(rows: string[][]): string {
  return rows
    .map((cells) => cells.map((cell) => cell.replace(/\r?\n|\r|\t/g, ' ')).join('\t'))
    .join('\n');
}

export function selectionCoversElement(selection: Selection | null, element: Element): boolean {
  if (!selection || selection.isCollapsed) return false;

  const elementRange = element.ownerDocument.createRange();
  elementRange.selectNodeContents(element);

  for (let index = 0; index < selection.rangeCount; index += 1) {
    const range = selection.getRangeAt(index);
    if (
      range.compareBoundaryPoints(Range.START_TO_START, elementRange) <= 0 &&
      range.compareBoundaryPoints(Range.END_TO_END, elementRange) >= 0
    ) {
      return true;
    }
  }

  return false;
}
