import { describe, expect, it } from 'vitest';
import { answerSegments, formatChatAnswer } from './format';

describe('formatChatAnswer', () => {
  it('trims surrounding whitespace', () => {
    expect(formatChatAnswer('  The answer [pages 1–2].  ')).toBe('The answer [pages 1–2].');
  });

  it('replaces empty and blank answers with a non-empty fallback', () => {
    expect(formatChatAnswer('')).toContain('The model returned an empty answer');
    expect(formatChatAnswer('   \n\t ')).toContain('The model returned an empty answer');
  });
});

describe('answerSegments', () => {
  it('splits an answer into text and clickable citations', () => {
    const segments = answerSegments(formatChatAnswer('Revenue doubled [pages 3–4], then dipped [page 7].'));
    expect(segments).toEqual([
      { kind: 'text', text: 'Revenue doubled ' },
      { kind: 'citation', citation: { pageStart: 3, pageEnd: 4 }, label: '[pages 3–4]' },
      { kind: 'text', text: ', then dipped ' },
      { kind: 'citation', citation: { pageStart: 7, pageEnd: 7 }, label: '[page 7]' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('always yields at least one renderable segment', () => {
    const segments = answerSegments(formatChatAnswer('   '));
    expect(segments.length).toBeGreaterThan(0);
    expect(segments.some((s) => s.kind === 'text' && s.text.length > 0)).toBe(true);
  });
});
