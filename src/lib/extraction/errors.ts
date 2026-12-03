/**
 * Maps pdf.js extraction failures to user-facing messages. Pure so the
 * wording is testable without spinning up a worker.
 */
export function describeExtractionError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'PasswordException') {
    return 'This PDF is password-protected and cannot be read. Try removing the password in a PDF editor first.';
  }
  if (name === 'InvalidPDFException') {
    return 'This file does not look like a valid PDF, or it is corrupted. Try re-exporting or re-downloading it.';
  }
  return 'Something went wrong while reading this PDF. Try again, or try a different file.';
}
