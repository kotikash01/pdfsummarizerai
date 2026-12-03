import { describe, expect, it } from 'vitest';
import { mergeOcrPages, ocrQualityNotice, runOcr } from './ocr';
import { OcrLanguageError } from './errors';
import type { OcrDeps } from './ocr';

function depsOver(results: { text?: string; confidence?: number; fail?: boolean }[]): {
  deps: OcrDeps;
  disposed: () => number;
} {
  let disposes = 0;
  let recognizeCalls = 0;
  return {
    deps: {
      renderPage: async () => ({ data: {} as ImageData }),
      recognize: async (_image, pageNumber) => {
        const result = results[recognizeCalls];
        recognizeCalls += 1;
        if (result?.fail) throw new Error(`render failed for page ${pageNumber}`);
        return { text: result?.text ?? 'Recognized text.', confidence: result?.confidence ?? 90 };
      },
      dispose: async () => {
        disposes += 1;
      },
    },
    disposed: () => disposes,
  };
}

describe('runOcr', () => {
  it('recognizes only the pages it is given, in order', async () => {
    const { deps } = depsOver([{}, {}, {}]);
    const seen: number[] = [];
    const outcome = await runOcr(new File([], 'scan.pdf'), [2, 5, 7], deps, (update) =>
      seen.push(update.page),
    );
    expect(outcome.pages.map((page) => page.pageNumber)).toEqual([2, 5, 7]);
    expect(outcome.lowConfidencePages).toEqual([]);
    expect(outcome.failedPages).toEqual([]);
    expect(seen).toEqual([2, 5, 7]);
  });

  it('flags pages below the confidence threshold', async () => {
    const { deps } = depsOver([{ text: 'Fuzzy text.', confidence: 42 }, { confidence: 88 }]);
    const outcome = await runOcr(new File([], 'scan.pdf'), [1, 2], deps);
    expect(outcome.lowConfidencePages).toEqual([1]);
  });

  it('continues past a failed page and reports it', async () => {
    const { deps } = depsOver([{ fail: true }, { text: 'Page two text.', confidence: 80 }]);
    const outcome = await runOcr(new File([], 'scan.pdf'), [1, 2], deps);
    expect(outcome.failedPages).toEqual([1]);
    expect(outcome.pages.map((page) => page.pageNumber)).toEqual([2]);
  });

  it('always disposes the recognizer, even when the run fails', async () => {
    const failing = depsOver([]);
    failing.deps.renderPage = async () => {
      throw new OcrLanguageError();
    };
    await expect(runOcr(new File([], 'scan.pdf'), [1], failing.deps)).rejects.toBeInstanceOf(
      OcrLanguageError,
    );
    expect(failing.disposed()).toBe(1);
  });
});

describe('mergeOcrPages', () => {
  it("replaces only the OCR'd pages and keeps the rest", () => {
    const extracted = [
      { pageNumber: 1, text: 'digital text' },
      { pageNumber: 2, text: '' },
      { pageNumber: 3, text: 'more digital text' },
    ];
    const merged = mergeOcrPages(extracted, [{ pageNumber: 2, text: 'ocr text', confidence: 90 }]);
    expect(merged).toEqual([
      { pageNumber: 1, text: 'digital text' },
      { pageNumber: 2, text: 'ocr text' },
      { pageNumber: 3, text: 'more digital text' },
    ]);
  });
});

describe('ocrQualityNotice', () => {
  it('mentions every problem class in one actionable notice', () => {
    const notice = ocrQualityNotice({
      pages: [
        { pageNumber: 2, text: 'a', confidence: 90 },
        { pageNumber: 3, text: 'b', confidence: 91 },
      ],
      lowConfidencePages: [3],
      failedPages: [4],
    });
    expect(notice).toMatch(/Pages 2, 3 .*OCR/i);
    expect(notice).toMatch(/confidence.*3/i);
    expect(notice).toMatch(/could not read page 4/i);
  });

  it('states the OCR pages when OCR ran cleanly at usable confidence', () => {
    expect(
      ocrQualityNotice({
        pages: [{ pageNumber: 2, text: 'text', confidence: 95 }],
        lowConfidencePages: [],
        failedPages: [],
      }),
    ).toMatch(/read with OCR/);
  });

  it('returns an empty notice when OCR was clean — the caller shows nothing', () => {
    expect(ocrQualityNotice({ pages: [], lowConfidencePages: [], failedPages: [] })).toBe('');
  });
});
