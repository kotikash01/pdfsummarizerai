const FALLBACK_ERROR_MESSAGE = 'Something went wrong. Please try again.';

/** Renders only non-empty messages: an Error with an empty message must fall back. */
export function toUserMessage(error: unknown): string {
  return error instanceof Error && error.message.trim() ? error.message : FALLBACK_ERROR_MESSAGE;
}
