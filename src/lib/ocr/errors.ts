/**
 * Maps OCR failures to user-facing messages. Pure so the wording is testable
 * without running Tesseract, and so no OCR error path can reach the user
 * blank — the same guarantee describeExtractionError gives extraction.
 */
export function describeOcrError(error: unknown): string {
  if (error instanceof OcrLanguageError) return error.message;
  return (
    'OCR could not read this page. The rest of the document was still processed — ' +
    'you can retry, or check that the scan is readable and try again.'
  );
}

/** Raised when the OCR language data itself cannot be loaded. */
export class OcrLanguageError extends Error {
  constructor(message = 'The OCR language data could not be downloaded. Check your connection and try again.') {
    super(message);
    this.name = 'OcrLanguageError';
  }
}
