import type { PageText } from '../types';

/** Raw position of one text item as reported by pdf.js getTextContent. */
export interface RawTextItem {
  readonly str: string;
  /** Left edge of the item, in page units. */
  readonly x: number;
  /** Baseline y in PDF coordinates (larger = higher on the page). */
  readonly y: number;
  /** Rendered width; estimated per character when omitted. */
  readonly width?: number;
  /** Line height used for paragraph-gap detection; 10 when omitted. */
  readonly height?: number;
}

export interface RawPage {
  readonly pageNumber: number;
  readonly items: readonly RawTextItem[];
}

export interface NormalizeOptions {
  /** Max vertical distance between items considered part of one line. */
  lineTolerance?: number;
  /** Horizontal gap between x positions that indicates a column break. */
  columnGap?: number;
  /** A vertical gap larger than this factor × line height starts a new paragraph. */
  paragraphGapFactor?: number;
}

interface NormalizeOptionsResolved {
  lineTolerance: number;
  columnGap: number;
  paragraphGapFactor: number;
}

const DEFAULTS: NormalizeOptionsResolved = {
  lineTolerance: 3,
  columnGap: 40,
  paragraphGapFactor: 2,
};

function withDefaults(options: NormalizeOptions): NormalizeOptionsResolved {
  return {
    lineTolerance: options.lineTolerance ?? DEFAULTS.lineTolerance,
    columnGap: options.columnGap ?? DEFAULTS.columnGap,
    paragraphGapFactor: options.paragraphGapFactor ?? DEFAULTS.paragraphGapFactor,
  };
}

/** Normalize a page's raw text items to a single reading-order text string. */
export function normalizePageItems(items: readonly RawTextItem[], options: NormalizeOptions = {}): string {
  const resolved = withDefaults(options);
  if (items.length === 0) return '';

  const boundaries = detectColumnBoundaries(items, resolved.columnGap);
  const columns = groupByColumn(items, boundaries);
  const columnTexts = columns.map((columnItems) =>
    renderColumn(columnItems, resolved.lineTolerance, resolved.paragraphGapFactor),
  );
  return columnTexts.filter((text) => text.length > 0).join('\n\n');
}

/** Normalize every page of a document; pages stay independent (page boundaries preserved). */
export function normalizePages(pages: readonly RawPage[], options: NormalizeOptions = {}): PageText[] {
  return pages.map((page) => ({ pageNumber: page.pageNumber, text: normalizePageItems(page.items, options) }));
}

/**
 * Single-column PDFs produce no boundaries. Multi-column layouts are detected
 * by gaps in the distribution of item x positions; leftmost column reads first.
 */
function detectColumnBoundaries(items: readonly RawTextItem[], columnGap: number): number[] {
  const xs = items.map((item) => item.x).sort((a, b) => a - b);
  const boundaries: number[] = [];
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - xs[i - 1] > columnGap) {
      const boundary = (xs[i] + xs[i - 1]) / 2;
      if (!boundaries.includes(boundary)) boundaries.push(boundary);
    }
  }
  return boundaries;
}

function groupByColumn(items: readonly RawTextItem[], boundaries: readonly number[]): RawTextItem[][] {
  const byColumn = new Map<number, RawTextItem[]>();
  for (const item of items) {
    const column = boundaries.filter((boundary) => boundary <= item.x).length;
    const bucket = byColumn.get(column);
    if (bucket) bucket.push(item);
    else byColumn.set(column, [item]);
  }
  return [...byColumn.keys()].sort((a, b) => a - b).map((column) => byColumn.get(column) ?? []);
}

function renderColumn(items: readonly RawTextItem[], lineTolerance: number, paragraphGapFactor: number): string {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = groupIntoLines(sorted, lineTolerance);
  return renderLines(lines, paragraphGapFactor);
}

function groupIntoLines(sorted: readonly RawTextItem[], lineTolerance: number): RawTextItem[][] {
  const lines: RawTextItem[][] = [];
  let current: RawTextItem[] = [];
  let referenceY = Number.NaN;
  for (const item of sorted) {
    if (current.length > 0 && referenceY - item.y > lineTolerance) {
      lines.push(current);
      current = [];
    }
    if (current.length === 0) referenceY = item.y;
    current.push(item);
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

function renderLines(lines: readonly (readonly RawTextItem[])[], paragraphGapFactor: number): string {
  let output = '';
  let previousY: number | null = null;
  let previousHeight = 0;
  for (const line of lines) {
    const text = renderLine(line);
    if (text.length === 0) continue;
    const y = line[0].y;
    const height = lineHeight(line);
    if (previousY !== null && previousY - y > paragraphGapFactor * previousHeight) output += '\n\n';
    else if (previousY !== null) output += '\n';
    output += text;
    previousY = y;
    previousHeight = height;
  }
  return output;
}

function renderLine(line: readonly RawTextItem[]): string {
  const sorted = [...line].sort((a, b) => a.x - b.x);
  let text = '';
  let previousEnd: number | null = null;
  for (const item of sorted) {
    if (previousEnd !== null && item.x - previousEnd > 1) text += ' ';
    text += item.str;
    previousEnd = item.x + (item.width ?? item.str.length * 5);
  }
  return text;
}

function lineHeight(line: readonly RawTextItem[]): number {
  return Math.max(...line.map((item) => item.height ?? 10));
}
