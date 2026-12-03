import { parseAnswerSegments } from '../citations/citations';
import type { AnswerSegment } from '../citations/citations';

const FALLBACK_ANSWER = 'The model returned an empty answer. Try rephrasing the question.';

/**
 * Normalizes a raw model answer into something safe to render: whitespace
 * trimmed, and an empty or blank answer replaced with a non-empty fallback
 * so no message the user sees can ever render as blank.
 */
export function formatChatAnswer(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : FALLBACK_ANSWER;
}

/**
 * Splits a formatted answer into text and citation segments for rendering.
 * A citation click highlights the source page in the reader panel.
 */
export function answerSegments(answer: string): AnswerSegment[] {
  return parseAnswerSegments(answer);
}
