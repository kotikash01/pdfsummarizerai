import type { Chunk } from '../types';
import type { DocumentSummary, SummaryProgress, SummaryProvider, SummaryRequest } from './provider';

const CANNED_SUMMARY: DocumentSummary = {
  executiveSummary: 'Canned executive summary.',
  keyPoints: ['Key point one', 'Key point two'],
  sections: [],
};

type ResponseFactory = (request: SummaryRequest) => DocumentSummary;

/**
 * Test double for the SummaryProvider interface: records every request it
 * receives (so tests can assert what the pipeline passed through) and
 * returns a canned or scripted response.
 */
export class MockSummaryProvider implements SummaryProvider {
  readonly name = 'mock';
  readonly requests: SummaryRequest[] = [];
  private readonly response: ResponseFactory;

  constructor(response?: DocumentSummary | ResponseFactory) {
    this.response =
      response === undefined
        ? (): DocumentSummary => CANNED_SUMMARY
        : typeof response === 'function'
          ? response
          : (): DocumentSummary => response;
  }

  async summarize(
    request: SummaryRequest,
    onProgress?: (progress: SummaryProgress) => void,
  ): Promise<DocumentSummary> {
    this.requests.push(request);
    onProgress?.({ phase: 'chunk', completed: 0, total: request.chunks.length });
    onProgress?.({ phase: 'combine', completed: request.chunks.length, total: request.chunks.length });
    return this.response(request);
  }
}

export function cannedSummaryFor(chunks: readonly Chunk[]): DocumentSummary {
  return {
    executiveSummary: `Summary of ${chunks.length} chunk(s).`,
    keyPoints: [],
    sections: chunks.map((chunk) => ({
      title: `Section for pages ${chunk.pageStart}–${chunk.pageEnd}`,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
      summary: chunk.text.slice(0, 40),
    })),
  };
}
