import { describe, expect, it } from 'vitest';
import { extractCitations, parseAnswerSegments } from './citations';

describe('parseAnswerSegments', () => {
  it('splits text and citations in order', () => {
    const segments = parseAnswerSegments('Revenue grew [pages 3–4] and costs fell [pages 7].');
    expect(segments).toEqual([
      { kind: 'text', text: 'Revenue grew ' },
      { kind: 'citation', citation: { pageStart: 3, pageEnd: 4 }, label: '[pages 3–4]' },
      { kind: 'text', text: ' and costs fell ' },
      { kind: 'citation', citation: { pageStart: 7, pageEnd: 7 }, label: '[pages 7]' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('accepts hyphen ranges and singular page', () => {
    const segments = parseAnswerSegments('[page 2] and [pages 5-6]');
    expect(segments.filter((s) => s.kind === 'citation')).toEqual([
      { kind: 'citation', citation: { pageStart: 2, pageEnd: 2 }, label: '[page 2]' },
      { kind: 'citation', citation: { pageStart: 5, pageEnd: 6 }, label: '[pages 5-6]' },
    ]);
  });

  it('returns a single text segment when there are no citations', () => {
    expect(parseAnswerSegments('no citations here')).toEqual([
      { kind: 'text', text: 'no citations here' },
    ]);
  });

  it('leaves malformed brackets as plain text', () => {
    const segments = parseAnswerSegments('bad [pages] and [pages 0–2] good');
    expect(segments).toEqual([{ kind: 'text', text: 'bad [pages] and [pages 0–2] good' }]);
  });
});

describe('extractCitations', () => {
  it('deduplicates repeated ranges preserving first appearance', () => {
    const citations = extractCitations('a [pages 2–3] b [pages 2–3] c [pages 5] d [pages 2–3]');
    expect(citations).toEqual([
      { pageStart: 2, pageEnd: 3 },
      { pageStart: 5, pageEnd: 5 },
    ]);
  });

  it('returns an empty list when nothing is cited', () => {
    expect(extractCitations('nothing cited')).toEqual([]);
  });
});
