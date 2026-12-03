import type { DocumentSummary } from '../providers/provider';
import type { TextGenerator } from '../translation/translate';

/** One flashcard: a question prompt and its answer, with source pages. */
export interface Flashcard {
  readonly question: string;
  readonly answer: string;
  readonly pageStart: number;
  readonly pageEnd: number;
}

export interface QuizOption {
  readonly text: string;
}

/** One quiz item: a question, three options, and the correct option's index. */
export interface QuizQuestion {
  readonly question: string;
  readonly options: readonly QuizOption[];
  readonly correctIndex: number;
  readonly pageStart: number;
  readonly pageEnd: number;
}

export class StudyError extends Error {
  constructor(message = 'The study materials came back in an unreadable format. Try generating them again.') {
    super(message);
    this.name = 'StudyError';
  }
}

const MAX_CARDS = 8;
const MAX_QUESTIONS = 5;

export function flashcardsPrompt(summary: DocumentSummary): string {
  return (
    'Create flashcards to help someone study this document. Base every card strictly on the ' +
    'material below; keep the [pages N–M] citation of the section each card came from. ' +
    'Respond with at most ' + MAX_CARDS + ' cards in exactly this format (one card per block):\n' +
    'Q: <question>\nA: <answer>\nPAGES: <N–M>\n\n' +
    'Document summary:\n' +
    `EXECUTIVE: ${summary.executiveSummary}\n` +
    summary.sections
      .map((section) => `SECTION [pages ${section.pageStart}–${section.pageEnd}]: ${section.title}. ${section.summary}`)
      .join('\n')
  );
}

export function quizPrompt(summary: DocumentSummary): string {
  return (
    'Create a multiple-choice quiz to test understanding of this document. Base every question ' +
    'strictly on the material below; keep the [pages N–M] citation of the section it came from. ' +
    'Respond with at most ' + MAX_QUESTIONS + ' questions in exactly this format (one per block):\n' +
    'Q: <question>\nA) <option>\nB) <option>\nC) <option>\nANSWER: <A|B|C>\nPAGES: <N–M>\n\n' +
    'Document summary:\n' +
    `EXECUTIVE: ${summary.executiveSummary}\n` +
    summary.sections
      .map((section) => `SECTION [pages ${section.pageStart}–${section.pageEnd}]: ${section.title}. ${section.summary}`)
      .join('\n')
  );
}

export async function generateFlashcards(
  summary: DocumentSummary,
  generate: TextGenerator,
): Promise<readonly Flashcard[]> {
  return parseFlashcards(await generate(flashcardsPrompt(summary)));
}

export function parseFlashcards(raw: string): readonly Flashcard[] {
  const cards: Flashcard[] = [];
  const pattern = /Q:\s*([\s\S]*?)\nA:\s*([\s\S]*?)\nPAGES:\s*(\d+)(?:\s*[–-]\s*(\d+))?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(raw)) !== null) {
    const question = match[1].trim();
    const answer = match[2].trim();
    if (question.length === 0 || answer.length === 0) continue;
    cards.push({
      question,
      answer,
      pageStart: Number(match[3]),
      pageEnd: match[4] === undefined ? Number(match[3]) : Number(match[4]),
    });
    if (cards.length === MAX_CARDS) break;
  }
  return cards;
}

export async function generateQuiz(
  summary: DocumentSummary,
  generate: TextGenerator,
): Promise<readonly QuizQuestion[]> {
  const parsed = parseQuiz(await generate(quizPrompt(summary)));
  if (parsed.length === 0) throw new StudyError();
  return parsed;
}

export function parseQuiz(raw: string): readonly QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  const pattern =
    /Q:\s*([\s\S]*?)\nA\)\s*([\s\S]*?)\nB\)\s*([\s\S]*?)\nC\)\s*([\s\S]*?)\nANSWER:\s*([ABC])\s*\nPAGES:\s*(\d+)(?:\s*[–-]\s*(\d+))?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(raw)) !== null) {
    const question = match[1].trim();
    const options = [match[2], match[3], match[4]].map((text) => ({ text: text.trim() }));
    if (question.length === 0 || options.some((option) => option.text.length === 0)) continue;
    questions.push({
      question,
      options,
      correctIndex: 'ABC'.indexOf(match[5]),
      pageStart: Number(match[6]),
      pageEnd: match[7] === undefined ? Number(match[6]) : Number(match[7]),
    });
    if (questions.length === MAX_QUESTIONS) break;
  }
  return questions;
}
