import type { PageText } from '../types';

/** A request sent from the main thread to the extraction worker. */
export type ExtractionRequest = {
  type: 'extract';
  file: File;
};

/** A response sent from the extraction worker back to the main thread. */
export type ExtractionResponse =
  | { type: 'progress'; page: number; total: number }
  | { type: 'done'; pages: PageText[] }
  | { type: 'error'; message: string };
