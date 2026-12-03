import type { Chunk } from '../types';

/** One past exchange in the chat transcript. */
export interface ChatTurn {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

export interface ChatRequest {
  readonly question: string;
  readonly chunks: readonly Chunk[];
  readonly history: readonly ChatTurn[];
}

/**
 * Document Q&A over the same chunks the summarizer used. Answers are plain
 * text that must contain [pages N–M] citations; the citation parser turns
 * them into clickable references in the UI.
 */
export interface ChatProvider {
  readonly name: string;
  answer(request: ChatRequest): Promise<string>;
}

/** Joins chunks into the document text handed to the model, page ranges preserved. */
export function documentTextFor(chunks: readonly Chunk[]): string {
  return chunks
    .map((chunk) => `[pages ${chunk.pageStart}–${chunk.pageEnd}]\n${chunk.text}`)
    .join('\n\n');
}
