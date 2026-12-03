import type { Chunk } from './types';
import type { SummaryLength, SummaryTone } from './providers/provider';

/**
 * Prompt templates for the real providers. Pure so wording is testable and
 * both WebLLM and BYOK send identical instructions.
 */

const LENGTH_HINTS: Record<SummaryLength, string> = {
  brief: 'Keep the summary to 2–3 sentences.',
  balanced: 'Keep the summary to one paragraph.',
  detailed: 'Write a thorough summary of up to three paragraphs.',
};

const TONE_HINTS: Record<SummaryTone, string> = {
  neutral: 'Use a neutral, factual tone.',
  executive: 'Write for a busy executive: lead with decisions and outcomes.',
  simple: 'Use plain, simple language a non-expert can follow.',
};

export const CHUNK_SUMMARY_INSTRUCTION =
  'Summarize the following document excerpt in 1–2 sentences. ' +
  'End with a citation in the form [pages N–M] using the page range given. ' +
  'Respond with "TITLE: <short section title>" on the first line, then the summary on the next line.';

export const COMBINE_INSTRUCTION =
  'You are given section summaries of one document, each tagged with its page range. ' +
  'Produce the final summary. Respond in exactly this format:\n' +
  'EXECUTIVE: <executive summary, preserving any [pages N–M] citations>\n' +
  'POINTS:\n- <key point 1>\n- <key point 2>\n... (up to 5 key points)\n' +
  'Keep the [pages N–M] citations from the section summaries wherever they apply.';

export function chunkSummaryPrompt(chunk: Chunk): string {
  return `${CHUNK_SUMMARY_INSTRUCTION}\n\n[pages ${chunk.pageStart}–${chunk.pageEnd}]\n${chunk.text}`;
}

export function combinePrompt(
  length: SummaryLength,
  tone: SummaryTone,
  chunkSummaries: readonly string[],
): string {
  return (
    `${COMBINE_INSTRUCTION}\n${LENGTH_HINTS[length]} ${TONE_HINTS[tone]}\n\n` +
    chunkSummaries.map((summary, index) => `SECTION ${index + 1}:\n${summary}`).join('\n\n')
  );
}

export interface ChatPromptInput {
  readonly question: string;
  readonly documentText: string;
  readonly history: readonly { readonly role: 'user' | 'assistant'; readonly text: string }[];
}

export const CHAT_INSTRUCTION =
  'Answer the user’s question using only the document text provided. ' +
  'Every claim must end with a citation in the form [pages N–M] pointing at the ' +
  'page(s) it came from. If the document does not contain the answer, say so and cite nothing.';

export function chatPrompt(input: ChatPromptInput): string {
  const history = input.history
    .map((turn) => `${turn.role === 'user' ? 'Q' : 'A'}: ${turn.text}`)
    .join('\n');
  const historyBlock = history.length > 0 ? `Previous conversation:\n${history}\n\n` : '';
  return `${CHAT_INSTRUCTION}\n\n${historyBlock}Document text:\n${input.documentText}\n\nQuestion: ${input.question}`;
}
