import { describe, expect, it } from 'vitest';
import { parseProtocolMessage } from './protocol';

describe('parseProtocolMessage', () => {
  it('ignores the pdf.js handshake message that arrives on the shared channel', () => {
    // pdf.js fake-worker mode emits this before any protocol traffic.
    const handshake = { sourceName: 'worker', targetName: 'main', action: 'ready', data: {} };
    expect(parseProtocolMessage(handshake)).toBeNull();
  });

  it('returns null for non-object and missing-type messages', () => {
    expect(parseProtocolMessage(null)).toBeNull();
    expect(parseProtocolMessage('error')).toBeNull();
    expect(parseProtocolMessage({ sourceName: 'worker' })).toBeNull();
  });

  it('parses valid progress, done, and error messages', () => {
    expect(parseProtocolMessage({ type: 'progress', page: 2, total: 5 })).toEqual({
      type: 'progress',
      page: 2,
      total: 5,
    });
    expect(parseProtocolMessage({ type: 'error', message: 'This PDF is password-protected.' })).toEqual({
      type: 'error',
      message: 'This PDF is password-protected.',
    });
    const done = parseProtocolMessage({ type: 'done', pages: [{ pageNumber: 1, text: 'Body.' }] });
    expect(done).toEqual({ type: 'done', pages: [{ pageNumber: 1, text: 'Body.' }] });
  });

  it('rejects protocol-typed messages with missing payload fields', () => {
    // An error response without a message must not be parsed as an error whose
    // message is undefined (undefined renders as an empty user-facing string).
    expect(parseProtocolMessage({ type: 'error' })).toBeNull();
    expect(parseProtocolMessage({ type: 'progress', page: 1 })).toBeNull();
  });
});

describe('ExtractionError message guarantee', () => {
  it('never carries an empty message, even when constructed from undefined', async () => {
    const { ExtractionError } = await import('./extract');
    // Regression: new Error(undefined).message is '' — the empty QA alert.
    expect(new ExtractionError(undefined as unknown as string).message).not.toBe('');
  });
});
