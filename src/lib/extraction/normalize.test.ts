import { describe, expect, it } from 'vitest';
import { normalizePageItems, normalizePages } from './normalize';
import type { RawPage, RawTextItem } from './normalize';

function item(str: string, x: number, y: number, extra: Partial<RawTextItem> = {}): RawTextItem {
  return { str, x, y, ...extra };
}

describe('normalizePageItems', () => {
  it('orders lines top to bottom and joins items within a line', () => {
    const items = [
      item('first', 50, 700),
      item('second', 50, 685),
      item('title', 50, 715),
    ];
    expect(normalizePageItems(items)).toBe('title\nfirst\nsecond');
  });

  it('orders items left to right within a line using gaps for spacing', () => {
    const items = [
      item('right', 120, 700, { width: 20 }),
      item('middle', 80, 700, { width: 30 }),
      item('left', 50, 700, { width: 20 }),
    ];
    expect(normalizePageItems(items)).toBe('left middle right');
  });

  it('reads a two-column layout left column first, then right column', () => {
    const items: RawTextItem[] = [
      // Left column
      item('Revenue grew 12%', 50, 700),
      item('Costs fell 8%', 50, 680),
      // Right column
      item('Outlook is positive', 350, 700),
      item('Margins expand', 350, 680),
    ];
    // Visually the raw order interleaves the columns row by row; the
    // normalizer must read the whole left column before the right column.
    expect(normalizePageItems(items, { columnGap: 40 })).toBe(
      'Revenue grew 12%\nCosts fell 8%\n\nOutlook is positive\nMargins expand',
    );
  });

  it('starts a new paragraph after a vertical gap larger than paragraphGapFactor × line height', () => {
    const items = [
      item('First paragraph line.', 50, 700, { height: 10 }),
      item('Second paragraph line.', 50, 690, { height: 10 }),
      // Gap of 40 units after a 10-unit line: clear paragraph break.
      item('New paragraph after gap.', 50, 650, { height: 10 }),
    ];
    expect(normalizePageItems(items)).toBe('First paragraph line.\nSecond paragraph line.\n\nNew paragraph after gap.');
  });

  it('returns an empty string for an empty page', () => {
    expect(normalizePageItems([])).toBe('');
  });
});

describe('normalizePages', () => {
  it('preserves page boundaries and page numbers', () => {
    const pageOne: RawPage = { pageNumber: 1, items: [item('Page one body.', 50, 700)] };
    const pageTwo: RawPage = { pageNumber: 2, items: [item('Page two body.', 50, 700)] };

    const result = normalizePages([pageOne, pageTwo]);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ pageNumber: 1, text: 'Page one body.' });
    expect(result[1]).toMatchObject({ pageNumber: 2, text: 'Page two body.' });
  });
});
