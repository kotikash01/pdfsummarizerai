import type { PageText } from './types';
import { chunkPages } from './chunking/chunk';
import type { ChunkOptions } from './chunking/chunk';
import type {
  DocumentSummary,
  SummaryLength,
  SummaryProgress,
  SummaryProvider,
  SummaryTone,
} from './providers/provider';

export interface SummarizeOptions {
  readonly length?: SummaryLength;
  readonly tone?: SummaryTone;
  readonly chunk?: ChunkOptions;
  readonly onProgress?: (progress: SummaryProgress) => void;
}

/** Chunks normalized pages and hands them to the chosen provider. */
export async function summarizeDocument(
  pages: readonly PageText[],
  provider: SummaryProvider,
  options: SummarizeOptions = {},
): Promise<DocumentSummary> {
  const chunks = chunkPages(pages, options.chunk);
  return provider.summarize(
    { chunks, length: options.length ?? 'balanced', tone: options.tone ?? 'neutral' },
    options.onProgress,
  );
}
