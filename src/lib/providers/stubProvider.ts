import type { Chunk } from '../types';
import type {
  DocumentSummary,
  SectionSummary,
  SummaryProgress,
  SummaryProvider,
  SummaryRequest,
} from './provider';

/**
 * Deterministic, offline stand-in for the AI layer. Derives the summary
 * shape from the chunks themselves so the UI shell is fully testable
 * before a real provider lands in PR2.
 */
export class StubSummaryProvider implements SummaryProvider {
  readonly name = 'stub';

  async summarize(
    request: SummaryRequest,
    onProgress?: (progress: SummaryProgress) => void,
  ): Promise<DocumentSummary> {
    const { chunks } = request;
    const total = chunks.length;

    const sections: SectionSummary[] = chunks.map((chunk, index) => ({
      title: `Section ${index + 1}`,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
      summary: `${sectionText(chunk)} [pages ${chunk.pageStart}–${chunk.pageEnd}]`,
    }));

    onProgress?.({ phase: 'combine', completed: total, total });

    const firstPage = total > 0 ? chunks[0].pageStart : 0;
    const lastPage = total > 0 ? chunks[total - 1].pageEnd : 0;
    const executiveSummary =
      total === 0
        ? 'This document contains no extractable text.'
        : `This document covers pages ${firstPage}–${lastPage} in ${total} section${total === 1 ? '' : 's'}. ` +
          sectionText(chunks[0]);

    const keyPoints = uniqueSentences(chunks, 5);

    return { executiveSummary, keyPoints, sections };
  }
}

function sectionText(chunk: Chunk): string {
  const sentences = firstSentences(chunk.text, 2);
  return sentences.length > 0 ? sentences.join(' ') : 'No readable text on these pages.';
}

function firstSentences(text: string, count: number): string[] {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (trimmed.length === 0) return [];
  return trimmed.split(/(?<=[.!?])\s+/).slice(0, count);
}

function uniqueSentences(chunks: readonly Chunk[], limit: number): string[] {
  const seen = new Set<string>();
  const points: string[] = [];
  for (const chunk of chunks) {
    const [sentence] = firstSentences(chunk.text, 1);
    if (!sentence || seen.has(sentence)) continue;
    seen.add(sentence);
    points.push(sentence);
    if (points.length === limit) break;
  }
  return points;
}
