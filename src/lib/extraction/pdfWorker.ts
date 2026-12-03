import * as pdfjs from 'pdfjs-dist';
import { describeExtractionError } from './errors';
import { normalizePageItems } from './normalize';
import type { ExtractionRequest, ExtractionResponse } from './protocol';
import type { PageText } from '../types';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;

self.onmessage = async (event: MessageEvent<ExtractionRequest>): Promise<void> => {
  const request = event.data;
  if (request.type !== 'extract') return;
  try {
    const data = await request.file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data });
    const doc = await loadingTask.promise;
    const pages: PageText[] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      const items = (content.items as unknown[]).filter(isTextItem).map((item) => ({
        str: item.str,
        x: item.transform[4],
        y: item.transform[5],
        width: item.width,
        height: item.transform[3],
      }));
      pages.push({ pageNumber, text: normalizePageItems(items) });
      page.cleanup();
      self.postMessage({ type: 'progress', page: pageNumber, total: doc.numPages } satisfies ExtractionResponse);
    }
    await loadingTask.destroy();
    self.postMessage({ type: 'done', pages } satisfies ExtractionResponse);
  } catch (error) {
    self.postMessage({ type: 'error', message: describeExtractionError(error) } satisfies ExtractionResponse);
  }
};

interface PositionedTextItem {
  str: string;
  transform: number[];
  width?: number;
}

function isTextItem(item: unknown): item is PositionedTextItem {
  return typeof item === 'object' && item !== null && 'str' in item;
}
