import { describe, expect, it } from 'vitest';
import { describeOcrError, OcrLanguageError } from './errors';

describe('describeOcrError', () => {
  it('never produces an empty message, even for unknown errors', () => {
    expect(describeOcrError(undefined)).not.toHaveLength(0);
    expect(describeOcrError(new Error(''))).not.toHaveLength(0);
    expect(describeOcrError('boom')).not.toHaveLength(0);
  });

  it('gives actionable advice for unreadable pages', () => {
    expect(describeOcrError(new Error('canvas failed'))).toMatch(/retry|try again/i);
  });

  it('explains language-data download failures', () => {
    const message = describeOcrError(new OcrLanguageError());
    expect(message).toMatch(/OCR language data|connection/i);
  });
});
