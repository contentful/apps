import { selectionCoversElement, toTabSeparated } from '@/utils/clipboard';

describe('toTabSeparated', () => {
  it('joins cells with tabs and rows with newlines', () => {
    expect(
      toTabSeparated([
        ['a', 'b'],
        ['c', 'd'],
      ])
    ).toBe('a\tb\nc\td');
  });

  it('replaces tabs and line breaks inside cells so columns stay aligned', () => {
    expect(toTabSeparated([['one\ttwo', 'three\r\nfour\nfive']])).toBe('one two\tthree four five');
  });

  it('returns an empty string for no rows', () => {
    expect(toTabSeparated([])).toBe('');
  });
});

describe('selectionCoversElement', () => {
  const setup = () => {
    document.body.innerHTML =
      '<p id="before">before</p><div id="target"><span id="inner">inner</span></div><p id="after">after</p>';
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    return { selection, target: document.getElementById('target')! };
  };

  const select = (selection: Selection, startNode: Node, endNode: Node) => {
    const range = document.createRange();
    range.setStartBefore(startNode);
    range.setEndAfter(endNode);
    selection.removeAllRanges();
    selection.addRange(range);
  };

  it('returns true when the selection spans the whole element', () => {
    const { selection, target } = setup();
    select(selection, document.getElementById('before')!, document.getElementById('after')!);
    expect(selectionCoversElement(selection, target)).toBe(true);
  });

  it('returns true when the selection is exactly the element contents', () => {
    const { selection, target } = setup();
    selection.selectAllChildren(target);
    expect(selectionCoversElement(selection, target)).toBe(true);
  });

  it('returns false when the selection is only part of the element', () => {
    const { selection, target } = setup();
    const range = document.createRange();
    range.setStart(document.getElementById('inner')!.firstChild!, 1);
    range.setEndAfter(document.getElementById('after')!);
    selection.addRange(range);
    expect(selectionCoversElement(selection, target)).toBe(false);
  });

  it('returns false when the selection starts inside the element', () => {
    const { selection, target } = setup();
    const range = document.createRange();
    range.setStartAfter(document.getElementById('inner')!);
    range.setEndAfter(document.getElementById('after')!);
    selection.addRange(range);
    expect(selectionCoversElement(selection, target)).toBe(false);
  });

  it('returns false when the selection is outside the element', () => {
    const { selection, target } = setup();
    selection.selectAllChildren(document.getElementById('before')!);
    expect(selectionCoversElement(selection, target)).toBe(false);
  });

  it('returns false for a collapsed or missing selection', () => {
    const { selection, target } = setup();
    expect(selectionCoversElement(selection, target)).toBe(false);
    expect(selectionCoversElement(null, target)).toBe(false);
  });
});
