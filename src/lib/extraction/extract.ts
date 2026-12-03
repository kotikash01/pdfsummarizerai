import type { PageText } from '../types';
import type { ExtractionRequest, ExtractionResponse } from './protocol';

/** Per-page extraction progress reported by the worker. */
export interface ExtractionUpdate {
  page: number;
  total: number;
}

export class ExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExtractionError';
  }
}

/**
 * Extracts normalized, reading-order page text from a PDF entirely in the
 * browser. The file is structured-cloned to a dedicated worker; it never
 * leaves the device.
 */
export function extractPdf(file: File, onUpdate?: (update: ExtractionUpdate) => void): Promise<PageText[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pdfWorker.ts', import.meta.url), { type: 'module' });
    const finish = (settle: () => void): void => {
      worker.terminate();
      settle();
    };
    worker.onmessage = (event: MessageEvent<ExtractionResponse>) => {
      const response = event.data;
      if (response.type === 'progress') {
        onUpdate?.({ page: response.page, total: response.total });
      } else if (response.type === 'done') {
        finish(() => resolve(response.pages));
      } else {
        finish(() => reject(new ExtractionError(response.message)));
      }
    };
    worker.onerror = (event) => {
      finish(() => reject(new ExtractionError(event.message || 'Something went wrong while reading this PDF.')));
    };
    worker.postMessage({ type: 'extract', file } satisfies ExtractionRequest);
  });
}
