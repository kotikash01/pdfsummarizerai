import { describe, expect, it } from 'vitest';
import { chunkPages } from './chunk';
import type { PageText } from '../types';

function page(pageNumber: number, text: string): PageText {
  return { pageNumber, text };
}

describe('chunkPages page-range preservation', () => {
  it('keeps every chunk within its pages and never loses text', () => {
    const pages = [
      page(1, 'Alpha page text.\n\nBeta page text.'),
      page(2, 'Gamma page text.'),
      page(3, 'Delta page text.\n\nEpsilon page text.'),
    ];

    const chunks = chunkPages(pages, { maxChars: 1000, minChars: 0 });

    // No chunk crosses a page boundary when minChars forbids it.
    for (const chunk of chunks) {
      expect(chunk.pageStart).toBe(chunk.pageEnd);
      expect(chunk.pageStart).toBeGreaterThanOrEqual(1);
      expect(chunk.pageEnd).toBeLessThanOrEqual(3);
    }
    // Page ranges are contiguous and monotonic.
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].pageStart).toBeGreaterThanOrEqual(chunks[i - 1].pageEnd);
    }
    // No text lost, order preserved.
    const rejoined = chunks.map((chunk) => chunk.text).join('\n\n');
    const original = pages.map((p) => p.text).join('\n\n');
    expect(rejoined.replace(/\n{2,}/g, '\n\n')).toBe(original.replace(/\n{2,}/g, '\n\n'));
  });

  it('merges small pages into one chunk and records the full page range', () => {
    const pages = [page(1, 'Short page one.'), page(2, 'Short page two.'), page(3, 'Short page three.')];

    const chunks = chunkPages(pages, { maxChars: 1000, minChars: 200 });

    expect(chunks).toHaveLength(1);
    expect(chunks[0].pageStart).toBe(1);
    expect(chunks[0].pageEnd).toBe(3);
    expect(chunks[0].text).toContain('Short page one.');
    expect(chunks[0].text).toContain('Short page three.');
  });

  it('splits oversized page text at sentence boundaries and keeps the page attribution', () => {
    const longText = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} says something useful.`).join(' ');
    const pages = [page(2, longText)];

    const chunks = chunkPages(pages, { maxChars: 500, minChars: 0 });

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.pageStart).toBe(2);
      expect(chunk.pageEnd).toBe(2);
      expect(chunk.text.length).toBeLessThanOrEqual(500);
      expect(chunk.text.endsWith('.')).toBe(true);
    }
    expect(chunks.map((chunk) => chunk.text).join(' ')).toContain('Sentence number 0 says something useful.');
    expect(chunks[chunks.length - 1].text).toContain('something useful.');
  });

  it('assigns sequential chunk ids', () => {
    const chunks = chunkPages(
      [page(1, 'One.'), page(2, 'Two.')],
      { maxChars: 1000, minChars: 0 },
    );
    expect(chunks.map((chunk) => chunk.id)).toEqual(['chunk-1', 'chunk-2']);
  });

  it('returns an empty array for pages without text', () => {
    expect(chunkPages([page(1, ''), page(2, '   \n  ')])).toEqual([]);
  });
});
