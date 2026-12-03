import { describe, expect, it } from 'vitest';
import { parseTranslation, translationPrompt, translateSummary } from './translate';
import type { DocumentSummary } from '../providers/provider';

const SUMMARY: DocumentSummary = {
  executiveSummary: 'The report recommends immediate action. [pages 1–2]',
  keyPoints: ['Revenue grew 10% [pages 1–2]', 'Costs fell [pages 3–3]'],
  sections: [
    { title: 'Background', pageStart: 1, pageEnd: 2, summary: 'Background text [pages 1–2]' },
    { title: 'Findings', pageStart: 3, pageEnd: 3, summary: 'Findings text [pages 3–3]' },
  ],
};

const GOOD_REPLY = [
  'EXECUTIVE: El informe recomienda acción inmediata. [pages 1–2]',
  'POINTS:',
  '- Los ingresos crecieron 10% [pages 1–2]',
  '- Los costos bajaron [pages 3–3]',
  'SECTIONS:',
  'SECTION 1',
  'TITLE: Antecedentes',
  'TEXT: Texto de antecedentes [pages 1–2]',
  'SECTION 2',
  'TITLE: Hallazgos',
  'TEXT: Texto de hallazgos [pages 3–3]',
].join('\n');

describe('translationPrompt', () => {
  it('names the target language and asks citations be kept', () => {
    const prompt = translationPrompt(SUMMARY, 'German');
    expect(prompt).toContain('into German');
    expect(prompt).toContain('Keep the [pages N–M] citations unchanged');
    expect(prompt).toContain('Revenue grew 10% [pages 1–2]');
  });
});

describe('parseTranslation', () => {
  it('round-trips a well-formed reply into the summary shape', () => {
    const parsed = parseTranslation(GOOD_REPLY, SUMMARY);
    expect(parsed.executiveSummary).toContain('acción inmediata');
    expect(parsed.keyPoints).toEqual(['Los ingresos crecieron 10% [pages 1–2]', 'Los costos bajaron [pages 3–3]']);
    expect(parsed.sections).toHaveLength(2);
    expect(parsed.sections[0]).toEqual({
      title: 'Antecedentes',
      pageStart: 1,
      pageEnd: 2,
      summary: 'Texto de antecedentes [pages 1–2]',
    });
  });

  it('never drifts page ranges: they come from the original sections', () => {
    const parsed = parseTranslation(GOOD_REPLY, SUMMARY);
    expect(parsed.sections.map((section) => [section.pageStart, section.pageEnd])).toEqual([
      [1, 2],
      [3, 3],
    ]);
  });

  it('falls back to the original section text when a block is missing', () => {
    const partial = 'EXECUTIVE: Hola.\nPOINTS:\n- Uno\nSECTIONS:\nSECTION 1\nTITLE: Uno\nTEXT: Texto uno';
    const parsed = parseTranslation(partial, SUMMARY);
    expect(parsed.sections[0].summary).toBe('Texto uno');
    expect(parsed.sections[1]).toEqual(SUMMARY.sections[1]);
  });

  it('throws a TranslationError on an unparseable reply rather than rendering blank', () => {
    expect(() => parseTranslation('The model rambled.', SUMMARY)).toThrow(/unreadable format/i);
  });
});

describe('translateSummary', () => {
  it('calls the generator with the prompt and tags the language', async () => {
    let received = '';
    const translated = await translateSummary(SUMMARY, 'Japanese', async (prompt) => {
      received = prompt;
      return GOOD_REPLY;
    });
    expect(received).toContain('into Japanese');
    expect(translated.language).toBe('Japanese');
    expect(translated.executiveSummary).toContain('acción inmediata'); // GOOD_REPLY is Spanish; parser is language-agnostic
  });
});
