import { createWorker } from 'tesseract.js';
import type { Worker as TesseractWorker } from 'tesseract.js';
import { OcrLanguageError } from './errors';
import type { OcrDeps, OcrImage } from './ocr';

/**
 * Browser implementation of the OCR deps: pdf.js renders flagged pages to a
 * canvas at the requested DPI on this thread, and one Tesseract worker is
 * created per run and reused for every page. Everything runs locally in the
 * browser; only Tesseract's one-time language data comes from a CDN, like the
 * WebLLM model download in local mode.
 */
export async function createBrowserOcrDeps(): Promise<OcrDeps> {
  let worker: TesseractWorker | null = null;
  let workerReady: Promise<TesseractWorker> | null = null;

  const getWorker = async (): Promise<TesseractWorker> => {
    if (worker) return worker;
    workerReady ??= createWorker('eng')
      .then((ready) => {
        worker = ready;
        return ready;
      })
      .catch(() => {
        workerReady = null;
        // A failed worker download is a connection problem, not a page problem.
        throw new OcrLanguageError();
      });
    return workerReady;
  };

  return {
    renderPage: async (file, pageNumber, dpi) => {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url,
      ).href;
      const data = await file.arrayBuffer();
      const task = pdfjs.getDocument({ data });
      const doc = await task.promise;
      try {
        const page = await doc.getPage(pageNumber);
        const viewport = page.getViewport({ scale: dpi / 72 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not create a canvas to render this page for OCR.');
        await page.render({ canvas, viewport }).promise;
        const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
        page.cleanup();
        return { data: imageData } satisfies OcrImage;
      } finally {
        await task.destroy();
      }
    },
    recognize: async (image) => {
      const tess = await getWorker();
      // Tesseract.js 6 cannot read raw ImageData ("Error attempting to read
      // image"), so repaint the pixels onto a canvas for the worker.
      const canvas = document.createElement('canvas');
      canvas.width = image.data.width;
      canvas.height = image.data.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not create a canvas for OCR recognition.');
      context.putImageData(image.data, 0, 0);
      const { data } = await tess.recognize(canvas);
      return { text: data.text, confidence: data.confidence };
    },
    dispose: async () => {
      if (worker) {
        await worker.terminate();
        worker = null;
        workerReady = null;
      }
    },
  };
}
