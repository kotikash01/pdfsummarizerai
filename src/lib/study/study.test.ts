import { describe, expect, it } from 'vitest';
import {
  flashcardsPrompt,
  generateFlashcards,
  generateQuiz,
  parseFlashcards,
  parseQuiz,
  quizPrompt,
} from './study';
import type { DocumentSummary } from '../providers/provider';

const SUMMARY: DocumentSummary = {
  executiveSummary: 'The report recommends action.',
  keyPoints: [],
  sections: [
    { title: 'Background', pageStart: 1, pageEnd: 2, summary: 'The company was founded in 1990 [pages 1–2].' },
    { title: 'Findings', pageStart: 3, pageEnd: 3, summary: 'Revenue grew every year [pages 3–3].' },
  ],
};

const FLASHCARD_REPLY = [
  'Q: When was the company founded?',
  'A: In 1990.',
  'PAGES: 1–2',
  '',
  'Q: What happened to revenue?',
  'A: It grew every year.',
  'PAGES: 3-3',
].join('\n');

const QUIZ_REPLY = [
  'Q: When was the company founded?',
  'A) 1985',
  'B) 1990',
  'C) 1995',
  'ANSWER: B',
  'PAGES: 1–2',
  '',
  'Q: What happened to revenue?',
  'A) It fell',
  'B) It stayed flat',
  'C) It grew every year',
  'ANSWER: C',
  'PAGES: 3-3',
].join('\n');

describe('parseFlashcards', () => {
  it('parses cards with en-dash and hyphen page ranges', () => {
    const cards = parseFlashcards(FLASHCARD_REPLY);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toEqual({
      question: 'When was the company founded?',
      answer: 'In 1990.',
      pageStart: 1,
      pageEnd: 2,
    });
    expect(cards[1].pageStart).toBe(3);
    expect(cards[1].pageEnd).toBe(3);
  });

  it('skips incomplete cards instead of producing blanks', () => {
    const cards = parseFlashcards('Q: Only a question without an answer.\n\n' + FLASHCARD_REPLY);
    expect(cards).toHaveLength(2);
    expect(cards.every((card) => card.question.length > 0 && card.answer.length > 0)).toBe(true);
  });

  it('caps at 8 cards', () => {
    const raw = Array.from({ length: 12 }, (_, index) => `Q: Q${index}\nA: A${index}\nPAGES: 1-2`).join('\n');
    expect(parseFlashcards(raw)).toHaveLength(8);
  });
});

describe('parseQuiz', () => {
  it('parses questions, options, and the correct index', () => {
    const quiz = parseQuiz(QUIZ_REPLY);
    expect(quiz).toHaveLength(2);
    expect(quiz[0].correctIndex).toBe(1);
    expect(quiz[0].options.map((option) => option.text)).toEqual(['1985', '1990', '1995']);
    expect(quiz[1].correctIndex).toBe(2);
    expect(quiz[1].pageStart).toBe(3);
  });

  it('skips malformed questions', () => {
    const malformed = 'Q: No options here.\nPAGES: 1-1\n\n' + QUIZ_REPLY;
    expect(parseQuiz(malformed)).toHaveLength(2);
  });
});

describe('generators', () => {
  it('generateFlashcards passes the summary through the prompt', async () => {
    let prompt = '';
    const cards = await generateFlashcards(SUMMARY, async (received) => {
      prompt = received;
      return FLASHCARD_REPLY;
    });
    expect(prompt).toContain('flashcards');
    expect(prompt).toContain('founded in 1990');
    expect(cards).toHaveLength(2);
  });

  it('generateQuiz throws an actionable StudyError when the reply is unusable', async () => {
    await expect(generateQuiz(SUMMARY, async () => 'I cannot do that.')).rejects.toThrow(
      /unreadable format/i,
    );
  });

  it('prompts constrain output size and demand citations', () => {
    expect(quizPrompt(SUMMARY)).toContain('at most 5 questions');
    expect(flashcardsPrompt(SUMMARY)).toContain('at most 8 cards');
    expect(quizPrompt(SUMMARY)).toContain('[pages');
  });
});
