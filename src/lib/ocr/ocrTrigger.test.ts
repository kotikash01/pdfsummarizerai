import { describe, expect, it } from 'vitest';
import { pagesNeedingOcr } from './ocrTrigger';
import type { PageText } from '../types';

function page(pageNumber: number, text: string): PageText {
  return { pageNumber, text };
}

describe('pagesNeedingOcr', () => {
  it('flags pages with no text', () => {
    expect(pagesNeedingOcr([page(1, '')])).toEqual([1]);
    expect(pagesNeedingOcr([page(1, '   \n  ')])).toEqual([1]);
  });

  it('flags pages below the minimum character threshold', () => {
    expect(pagesNeedingOcr([page(1, 'Too short.')])).toEqual([1]);
  });

  it('does not flag healthy text pages', () => {
    const healthy = page(1, 'This page has a perfectly healthy text layer extracted digitally.');
    expect(pagesNeedingOcr([healthy])).toEqual([]);
  });

  it('flags pages whose text layer is mostly noise characters', () => {
    // Broken encodings produce replacement chars and private-use glyphs.
    const noisy = `${'\uFFFD\uE000\u0001'.repeat(10)} some words here`;
    expect(pagesNeedingOcr([page(1, noisy)])).toEqual([1]);
  });

  it('only flags the pages that need it, preserving order and numbers', () => {
    const pages = [
      page(1, 'A full page of healthy digital text that needs no OCR at all.'),
      page(2, ''),
      page(3, 'Another full page of healthy digital text, also fine on its own.'),
      page(4, 'Short.'),
    ];
    expect(pagesNeedingOcr(pages)).toEqual([2, 4]);
  });

  it('honors custom thresholds', () => {
    const text = page(1, 'Exactly forty characters, give or take a few.');
    expect(pagesNeedingOcr([text], { minChars: 200 })).toEqual([1]);
    expect(pagesNeedingOcr([text], { minChars: 2 })).toEqual([]);
  });
});
