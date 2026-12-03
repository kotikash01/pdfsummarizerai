import type { PageText } from '../types';

export interface OcrTriggerOptions {
  /**
   * Pages whose normalized text is shorter than this are treated as having
   * no usable text layer. Default 24 characters.
   */
  minChars?: number;
  /**
   * Ratio of control/unprintable characters above which a page's text layer
   * is considered suspicious (common in broken extractions). Default 0.05.
   */
  maxNoiseRatio?: number;
}

/**
 * Decides which pages need OCR. Pure so the threshold policy is testable
 * without pdf.js, Tesseract, or a DOM.
 *
 * A page is flagged when it has (almost) no text, or when its text layer is
 * suspicious — mostly noise characters such as the replacement char or
 * private-use glyphs that PDFs with broken encodings produce.
 */
export function pagesNeedingOcr(
  pages: readonly PageText[],
  options: OcrTriggerOptions = {},
): number[] {
  const minChars = options.minChars ?? 24;
  const maxNoiseRatio = options.maxNoiseRatio ?? 0.05;
  return pages
    .filter((page) => {
      const text = page.text.trim();
      if (text.length < minChars) return true;
      return noiseRatio(text) > maxNoiseRatio;
    })
    .map((page) => page.pageNumber);
}

function noiseRatio(text: string): number {
  let noise = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const printable =
      (code >= 0x20 && code < 0x7f) || // ASCII
      (code >= 0xa0 && code < 0x2000) || // Latin-1 and general punctuation start
      (code >= 0x2018 && code <= 0x201f) || // smart quotes and dashes
      code === 0x2013 ||
      code === 0x2014 ||
      code === 0x2026;
    if (!printable) noise += 1;
  }
  return noise / text.length;
}
