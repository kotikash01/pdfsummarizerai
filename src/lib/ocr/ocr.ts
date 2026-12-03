import type { PageText } from '../types';
import { OcrLanguageError } from './errors';

/** Render resolution for OCR: 300 DPI over pdf.js's 72 DPI base. */
export const OCR_DPI = 300;
/** Pages whose mean recognition confidence falls below this are flagged low quality. */
export const OCR_CONFIDENCE_THRESHOLD = 60;

export interface OcrPageResult {
  readonly pageNumber: number;
  readonly text: string;
  readonly confidence: number;
}

export interface OcrOutcome {
  readonly pages: readonly OcrPageResult[];
  /** Page numbers whose confidence landed below the threshold. */
  readonly lowConfidencePages: readonly number[];
  /** Page numbers that could not be read at all. */
  readonly failedPages: readonly number[];
}

/** A rendered page bitmap handed to the recognizer. */
export interface OcrImage {
  readonly data: ImageData;
}

export interface OcrDeps {
  /** Renders one PDF page at the given DPI. Injectable so tests need no pdf.js or canvas. */
  renderPage(file: File, pageNumber: number, dpi: number): Promise<OcrImage>;
  /** Recognizes one rendered page. Injectable so tests need no Tesseract. */
  recognize(image: OcrImage, pageNumber: number): Promise<{ text: string; confidence: number }>;
  /** Release all OCR resources; called once when the run ends. */
  dispose(): Promise<void>;
}

export interface OcrUpdate {
  readonly page: number;
  readonly total: number;
}

export class OcrError extends Error {
  constructor(message: string) {
    super(message || 'OCR could not read this page.');
    this.name = 'OcrError';
  }
}

/**
 * Runs OCR over the flagged pages only, reusing one recognizer for the whole
 * run. Never throws for an unreadable page: that page lands in
 * `failedPages` so the caller can proceed with the rest and surface a
 * quality notice. Only a totally unusable recognizer rejects.
 */
export async function runOcr(
  file: File,
  pageNumbers: readonly number[],
  deps: OcrDeps,
  onUpdate?: (update: OcrUpdate) => void,
): Promise<OcrOutcome> {
  const pages: OcrPageResult[] = [];
  const lowConfidencePages: number[] = [];
  const failedPages: number[] = [];
  const total = pageNumbers.length;

  try {
    for (let index = 0; index < total; index += 1) {
      const pageNumber = pageNumbers[index];
      onUpdate?.({ page: pageNumber, total });
      try {
        const image = await deps.renderPage(file, pageNumber, OCR_DPI);
        const result = await deps.recognize(image, pageNumber);
        const text = result.text.trim();
        pages.push({ pageNumber, text, confidence: result.confidence });
        if (text.length > 0 && result.confidence < OCR_CONFIDENCE_THRESHOLD) {
          lowConfidencePages.push(pageNumber);
        }
      } catch (error: unknown) {
        if (error instanceof OcrLanguageError) throw error;
        failedPages.push(pageNumber);
      }
    }
  } finally {
    await deps.dispose();
  }

  return { pages, lowConfidencePages, failedPages };
}

/** Merges OCR results into extracted pages, replacing the flagged pages' text. */
export function mergeOcrPages(
  extracted: readonly PageText[],
  ocrPages: readonly OcrPageResult[],
): PageText[] {
  const byPage = new Map(ocrPages.map((page) => [page.pageNumber, page]));
  return extracted.map((page) => {
    const ocr = byPage.get(page.pageNumber);
    return ocr ? { pageNumber: page.pageNumber, text: ocr.text } : page;
  });
}

/**
 * The notice shown when any OCR text reached the summary. States which pages
 * were OCR'd, that quality may be lower, and what the user can do — the
 * pattern the no-WebGPU fallback established.
 */
export function ocrQualityNotice(result: OcrOutcome): string {
  const parts: string[] = [];
  const ocrNumbers = result.pages.map((page) => page.pageNumber);
  if (ocrNumbers.length > 0) {
    parts.push(
      `Pages ${ocrNumbers.join(', ')} had no readable text layer and were read with OCR, ` +
        'so their text may be less accurate than a digital PDF.',
    );
  }
  if (result.lowConfidencePages.length > 0) {
    parts.push(
      `Low recognition confidence on page${result.lowConfidencePages.length === 1 ? '' : 's'} ` +
        `${result.lowConfidencePages.join(', ')} — double-check anything cited there.`,
    );
  }
  if (result.failedPages.length > 0) {
    parts.push(
      `OCR could not read page${result.failedPages.length === 1 ? '' : 's'} ` +
        `${result.failedPages.join(', ')}; those pages were skipped.`,
    );
  }
  return parts.join(' ');
}
