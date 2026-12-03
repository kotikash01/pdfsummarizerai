import type { DocumentSummary, SectionSummary, SummaryProgress, SummaryRequest } from './provider';
import { chunkSummaryPrompt, combinePrompt } from '../prompts';
import { extractCitations } from '../citations/citations';
import type { Citation } from '../citations/citations';

/**
 * One call to the underlying LLM. Providers implement this; the hierarchical
 * strategy stays provider-agnostic and testable with a fake.
 */
export type LlmCaller = (prompt: string) => Promise<string>;

/**
 * Hierarchical summarization: summarize each chunk (prompt carries the
 * chunk's page range so the model can cite it), then combine the chunk
 * summaries into the final outputs. Citations survive into the result; any
 * section whose model output lost its citation gets the chunk's own page
 * range re-attached, so [pages N–M] references are never silently dropped.
 */
export async function summarizeHierarchically(
  request: SummaryRequest,
  callLlm: LlmCaller,
  onProgress?: (progress: SummaryProgress) => void,
): Promise<DocumentSummary> {
  const { chunks, length, tone } = request;
  const total = chunks.length;

  if (total === 0) {
    return {
      executiveSummary: 'This document contains no extractable text.',
      keyPoints: [],
      sections: [],
    };
  }

  const chunkSummaries: string[] = [];
  const sections: SectionSummary[] = [];
  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index];
    onProgress?.({ phase: 'chunk', completed: index, total });
    const raw = await callLlm(chunkSummaryPrompt(chunk));
    const parsed = parseChunkSummary(raw, chunk.pageStart, chunk.pageEnd);
    chunkSummaries.push(parsed.summary);
    sections.push({
      title: parsed.title || `Section ${index + 1}`,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
      summary: parsed.summary,
    });
  }

  onProgress?.({ phase: 'combine', completed: total, total });
  const combined = await callLlm(combinePrompt(length, tone, chunkSummaries));
  const finalSummary = parseCombinedSummary(combined);

  return {
    executiveSummary: finalSummary.executiveSummary,
    keyPoints: finalSummary.keyPoints,
    sections,
  };
}

export interface ParsedChunkSummary {
  readonly title: string;
  readonly summary: string;
}

/**
 * Parses the chunk-level model output ("TITLE: <title>" first line, summary
 * after). Falls back to the raw text when the format is not followed.
 */
export function parseChunkSummary(raw: string, pageStart: number, pageEnd: number): ParsedChunkSummary {
  const lines = raw.trim().split(/\r?\n/);
  const titleLine = lines[0] ?? '';
  const titleMatch = /^TITLE:\s*(.+)$/i.exec(titleLine);
  const title = titleMatch ? titleMatch[1].trim() : '';
  const body = (titleMatch ? lines.slice(1).join('\n') : raw).trim();

  const citations = extractCitations(body);
  const summary = citations.length > 0 ? body : `${body} [pages ${pageStart}–${pageEnd}]`.trim();
  return { title, summary };
}

export interface ParsedCombinedSummary {
  readonly executiveSummary: string;
  readonly keyPoints: readonly string[];
}

/** Parses the combined output (EXECUTIVE: line, then a POINTS: bullet list). */
export function parseCombinedSummary(raw: string): ParsedCombinedSummary {
  const executiveMatch = /EXECUTIVE:\s*([\s\S]*?)(?=\nPOINTS:|$)/i.exec(raw);
  const pointsMatch = /POINTS:\s*\n?([\s\S]*)/i.exec(raw);
  // Without an EXECUTIVE: line, keep any free-form text but never let the
  // POINTS block or an empty string stand in as the executive summary.
  const executiveSummary = (
    executiveMatch ? executiveMatch[1] : pointsMatch ? raw.slice(0, pointsMatch.index) : raw
  ).trim();

  const keyPoints = pointsMatch
    ? pointsMatch[1]
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s*[-*]\s*/, '').trim())
        .filter((line) => line.length > 0)
    : [];

  return {
    executiveSummary:
      executiveSummary.length > 0 ? executiveSummary : 'This document contains no extractable text.',
    keyPoints: keyPoints.slice(0, 5),
  };
}

/** Collects the page ranges cited across a summary, for the reader panel. */
export function citedPages(summary: DocumentSummary): Citation[] {
  const texts = [
    summary.executiveSummary,
    ...summary.keyPoints,
    ...summary.sections.map((section) => section.summary),
  ];
  const seen = new Set<string>();
  const citations: Citation[] = [];
  for (const text of texts) {
    for (const citation of extractCitations(text)) {
      const key = `${citation.pageStart}-${citation.pageEnd}`;
      if (seen.has(key)) continue;
      seen.add(key);
      citations.push(citation);
    }
  }
  return citations;
}
