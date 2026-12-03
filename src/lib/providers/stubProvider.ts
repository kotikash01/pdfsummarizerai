import type { Chunk } from '../types';
import type {
  DocumentSummary,
  SectionSummary,
  SummaryProgress,
  SummaryProvider,
  SummaryRequest,
} from './provider';
import type { ChatRequest } from '../chat/chatProvider';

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

  /** Deterministic cited answer, so chat is exercisable offline. */
  async answer(request: ChatRequest): Promise<string> {
    const question = request.question.trim();
    const firstChunk = request.chunks[0];
    const cited =
      firstChunk === undefined
        ? 'The document has no readable pages to answer from.'
        : `Regarding “${question}”: ${firstSentences(firstChunk.text, 1)[0] ?? 'the document has no readable text on this page.'} [pages ${firstChunk.pageStart}–${firstChunk.pageEnd}]`;
    return cited;
  }

  /**
   * Deterministic free-form completion, so translation and study tools work
   * offline. Detects the three structured prompt kinds and emits a valid,
   * minimal response in each expected format, derived from the summary text
   * embedded in the prompt itself.
   */
  async generate(prompt: string): Promise<string> {
    if (prompt.startsWith('Create flashcards')) return stubFlashcards(prompt);
    if (prompt.startsWith('Create a multiple-choice quiz')) return stubQuiz(prompt);
    if (prompt.startsWith('Translate the following document summary')) return stubTranslation(prompt);
    const lines = prompt
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    return lines[lines.length - 1] ?? '';
  }
}

interface StubSection {
  readonly title: string;
  readonly text: string;
  readonly pageStart: number;
  readonly pageEnd: number;
}

function stubSections(prompt: string): readonly StubSection[] {
  const sections: StubSection[] = [];
  const pattern =
    /SECTION \[pages (\d+)[–-](\d+)\]:\s*([^.\n]+)\.\s*([^\n]*)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(prompt)) !== null) {
    sections.push({
      pageStart: Number(match[1]),
      pageEnd: Number(match[2]),
      title: match[3].trim(),
      text: match[4].trim(),
    });
  }
  return sections;
}

function stubFlashcards(prompt: string): string {
  return stubSections(prompt)
    .map(
      (section) =>
        `Q: What does the document say about ${section.title}?\n` +
        `A: ${section.text}\nPAGES: ${section.pageStart}–${section.pageEnd}`,
    )
    .join('\n\n');
}

function stubQuiz(prompt: string): string {
  return stubSections(prompt)
    .map(
      (section) =>
        `Q: Which statement matches the section “${section.title}”?\n` +
        `A) ${section.text}\nB) The document does not discuss this.\n` +
        `C) The document states the opposite.\nANSWER: A\nPAGES: ${section.pageStart}–${section.pageEnd}`,
    )
    .join('\n\n');
}

/**
 * Re-emits the summary block at the end of the translation prompt — it is
 * already in the exact EXECUTIVE/POINTS/SECTIONS response format.
 */
function stubTranslation(prompt: string): string {
  return prompt.slice(prompt.lastIndexOf('EXECUTIVE:'));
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
