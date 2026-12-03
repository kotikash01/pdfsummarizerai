import { describe, expect, it } from 'vitest';
import { describeExtractionError } from './errors';

function errorNamed(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

describe('describeExtractionError', () => {
  it('explains password-protected PDFs', () => {
    expect(describeExtractionError(errorNamed('PasswordException'))).toMatch(/password-protected/i);
  });

  it('explains corrupt or invalid PDFs', () => {
    expect(describeExtractionError(errorNamed('InvalidPDFException'))).toMatch(/valid PDF|corrupted/i);
  });

  it('falls back to a generic retry message', () => {
    expect(describeExtractionError(new Error('boom'))).toMatch(/try again/i);
    expect(describeExtractionError(undefined)).toMatch(/try again/i);
  });
});
