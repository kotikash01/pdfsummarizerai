import { describe, expect, it } from 'vitest';
import { toUserMessage } from './errors';

describe('toUserMessage', () => {
  it('passes through a real error message', () => {
    expect(toUserMessage(new Error('boom'))).toBe('boom');
  });

  it('falls back for an Error with an empty message', () => {
    // Regression: an empty error message rendered as an empty alert in QA.
    expect(toUserMessage(new Error(''))).toMatch(/something went wrong/i);
    expect(toUserMessage(new Error('   '))).toMatch(/something went wrong/i);
  });

  it('falls back for non-Error rejections', () => {
    expect(toUserMessage(undefined)).toMatch(/something went wrong/i);
    expect(toUserMessage('timeout')).toMatch(/something went wrong/i);
  });
});
