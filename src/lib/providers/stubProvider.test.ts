import { describe, expect, it } from 'vitest';
import { StubSummaryProvider } from './stubProvider';
import type { Chunk } from '../types';
import { flashcardsPrompt, parseFlashcards, parseQuiz, quizPrompt } from '../study/study';
import { parseTranslation } from '../translation/translate';
import type { DocumentSummary } from './provider';

const CHUNKS: readonly Chunk[] = [
  { id: 'chunk-1', pageStart: 1, pageEnd: 2, text: 'Revenue grew twelve percent. Churn fell to three percent.' },
];

const SUMMARY: DocumentSummary = {
  executiveSummary: 'The company completed most of its migration in June.',
  keyPoints: ['Cost savings reached four million dollars.'],
  sections: [
    {
      title: 'Cloud Adoption',
      pageStart: 1,
      pageEnd: 2,
      summary: 'Eighty percent of workloads moved in June. [pages 1–2]',
    },
  ],
};

describe('StubSummaryProvider offline generation', () => {
  it('emits flashcards the parser accepts, derived from the prompt sections', async () => {
    const stub = new StubSummaryProvider();
    const raw = await stub.generate(flashcardsPrompt(SUMMARY));
    const cards = parseFlashcards(raw);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards[0]).toMatchObject({ pageStart: 1, pageEnd: 2 });
    expect(cards[0].question).toContain('Cloud Adoption');
    expect(cards[0].answer.length).toBeGreaterThan(0);
  });

  it('emits quiz questions the parser accepts with a correct answer letter', async () => {
    const stub = new StubSummaryProvider();
    const raw = await stub.generate(quizPrompt(SUMMARY));
    const questions = parseQuiz(raw);
    expect(questions.length).toBeGreaterThan(0);
    expect(questions[0].options).toHaveLength(3);
    expect(questions[0].correctIndex).toBeGreaterThanOrEqual(0);
    expect(questions[0].correctIndex).toBeLessThan(3);
    expect(questions[0].pageStart).toBe(1);
  });

  it('echoes the translation prompt summary tail so parseTranslation succeeds', async () => {
    const stub = new StubSummaryProvider();
    const prompt =
      'Translate the following document summary into Spanish. Respond in exactly this format:\n' +
      `EXECUTIVE: ${SUMMARY.executiveSummary}\nPOINTS:\n- ${SUMMARY.keyPoints[0]}\nSECTIONS:\nSECTION 1\nTITLE: Cloud Adoption\nTEXT: Eighty percent of workloads moved in June.`;
    const raw = await stub.generate(prompt);
    const parsed = parseTranslation(raw, SUMMARY);
    expect(parsed.executiveSummary).toBe(SUMMARY.executiveSummary);
    expect(parsed.keyPoints).toEqual([SUMMARY.keyPoints[0]]);
    expect(parsed.sections[0].title).toBe('Cloud Adoption');
  });

  it('answers chat with a page citation even offline', async () => {
    const stub = new StubSummaryProvider();
    const answer = await stub.answer({ question: 'How did revenue do?', chunks: CHUNKS, history: [] });
    expect(answer).toContain('[pages 1–2]');
  });
});
