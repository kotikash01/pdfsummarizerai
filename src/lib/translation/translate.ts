import type { DocumentSummary, SectionSummary } from '../providers/provider';

/** Target languages offered in the UI. Values are model-friendly names. */
export const TRANSLATION_LANGUAGES = [
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Italian',
  'Dutch',
  'Chinese (Simplified)',
  'Japanese',
  'Korean',
  'Arabic',
  'Hindi',
] as const;

export type TranslationLanguage = (typeof TRANSLATION_LANGUAGES)[number];

/**
 * Anything that can run a free-form instruction. Both real providers
 * implement it; tests inject a fake.
 */
export type TextGenerator = (prompt: string) => Promise<string>;

export class TranslationError extends Error {
  constructor(message = 'The translation came back in an unreadable format. Try again, or pick another language.') {
    super(message);
    this.name = 'TranslationError';
  }
}

export interface TranslatedSummary {
  readonly language: TranslationLanguage;
  readonly executiveSummary: string;
  readonly keyPoints: readonly string[];
  readonly sections: readonly SectionSummary[];
}

export function translationPrompt(summary: DocumentSummary, language: TranslationLanguage): string {
  const sections = summary.sections
    .map((section, index) => `SECTION ${index + 1}\nTITLE: ${section.title}\nTEXT: ${section.summary}`)
    .join('\n');
  return (
    `Translate the following document summary into ${language}. ` +
    'Translate the meaning faithfully; do not add information. ' +
    'Keep the [pages N–M] citations unchanged. Respond in exactly this format:\n' +
    'EXECUTIVE: <translated executive summary>\n' +
    'POINTS:\n- <translated key point>\n... one line per key point\n' +
    `SECTIONS:\n${sections.length > 0 ? 'SECTION <n>\nTITLE: <translated title>\nTEXT: <translated section summary>\n... one block per section, in order' : '(none)'}\n\n` +
    `EXECUTIVE: ${summary.executiveSummary}\n` +
    `POINTS:\n${summary.keyPoints.map((point) => `- ${point}`).join('\n')}\n` +
    `SECTIONS:\n${sections}`
  );
}

/**
 * Translates a summary with one model call and parses the structured reply
 * back into the same shape. Page ranges live on the original sections and
 * are re-attached by index, so translations can never drift them.
 */
export async function translateSummary(
  summary: DocumentSummary,
  language: TranslationLanguage,
  generate: TextGenerator,
): Promise<TranslatedSummary> {
  const raw = await generate(translationPrompt(summary, language));
  return { ...parseTranslation(raw, summary), language };
}

export function parseTranslation(raw: string, original: DocumentSummary): Omit<TranslatedSummary, 'language'> {
  const executiveMatch = /EXECUTIVE:\s*([\s\S]*?)(?=\nPOINTS:|$)/i.exec(raw);
  const pointsMatch = /POINTS:\s*\n?([\s\S]*?)(?=\nSECTIONS:|$)/i.exec(raw);
  const sectionsMatch = /SECTIONS:\s*\n?([\s\S]*)$/i.exec(raw);

  const executiveSummary = (executiveMatch?.[1] ?? '').trim();
  if (executiveSummary.length === 0) throw new TranslationError();

  const keyPoints = (pointsMatch?.[1] ?? '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*]\s*/, '').trim())
    .filter((line) => line.length > 0);

  const sections: SectionSummary[] = original.sections.map((section, index) => {
    const block = sectionBlock(sectionsMatch?.[1] ?? '', index);
    return {
      pageStart: section.pageStart,
      pageEnd: section.pageEnd,
      title: block.title.length > 0 ? block.title : section.title,
      summary: block.text.length > 0 ? block.text : section.summary,
    };
  });

  return { executiveSummary, keyPoints, sections };
}

function sectionBlock(block: string, index: number): { title: string; text: string } {
  const pattern = new RegExp(`SECTION\\s*${index + 1}\\s*\\n([\\s\\S]*?)(?=\\nSECTION\\s*\\d+\\s*\\n|$)`, 'i');
  const match = pattern.exec(block);
  if (!match) return { title: '', text: '' };
  const body = match[1];
  const titleMatch = /TITLE:\s*(.+)/i.exec(body);
  const textMatch = /TEXT:\s*([\s\S]*?)(?=\nTITLE:|$)/i.exec(body);
  return { title: titleMatch?.[1]?.trim() ?? '', text: textMatch?.[1]?.trim() ?? '' };
}
