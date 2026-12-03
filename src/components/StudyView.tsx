import { useState } from 'react';
import { generateFlashcards, generateQuiz } from '../lib/study/study';
import type { Flashcard, QuizQuestion } from '../lib/study/study';
import { toUserMessage } from '../lib/errors';
import type { DocumentSummary } from '../lib/providers/provider';
import type { TextGenerator } from '../lib/translation/translate';

interface StudyViewProps {
  readonly summary: DocumentSummary;
  readonly generate: TextGenerator;
}

type Mode = 'flashcards' | 'quiz';

/**
 * Study tab: flashcards and a multiple-choice quiz generated from the
 * document summary with the active AI provider — local mode keeps every
 * byte on the device, BYOK sends only the summary to the chosen provider.
 */
export function StudyView({ summary, generate }: StudyViewProps) {
  const [mode, setMode] = useState<Mode>('flashcards');
  const [flashcards, setFlashcards] = useState<readonly Flashcard[] | null>(null);
  const [quiz, setQuiz] = useState<readonly QuizQuestion[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generateFor = (target: Mode): void => {
    setPending(true);
    setError(null);
    const loader = target === 'flashcards' ? generateFlashcards : generateQuiz;
    loader(summary, generate)
      .then((result) => {
        if (target === 'flashcards') setFlashcards(result as readonly Flashcard[]);
        else setQuiz(result as readonly QuizQuestion[]);
      })
      .catch((thrown: unknown) => setError(toUserMessage(thrown)))
      .finally(() => setPending(false));
  };

  const hasContent = (flashcards !== null && flashcards.length > 0) || (quiz !== null && quiz.length > 0);
  const emptyResult =
    !pending && !error && ((mode === 'flashcards' && flashcards !== null && flashcards.length === 0) ||
      (mode === 'quiz' && quiz !== null && quiz.length === 0));

  return (
    <div className="study" aria-label="Study mode">
      <div className="study__bar">
        <div className="study__toggle" role="tablist" aria-label="Study mode type">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'flashcards'}
            className={mode === 'flashcards' ? 'study__mode study__mode--active' : 'study__mode'}
            onClick={() => setMode('flashcards')}
          >
            Flashcards
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'quiz'}
            className={mode === 'quiz' ? 'study__mode study__mode--active' : 'study__mode'}
            onClick={() => setMode('quiz')}
          >
            Quiz
          </button>
        </div>
        <button
          type="button"
          className="primary"
          disabled={pending}
          onClick={() => generateFor(mode)}
        >
          {pending
            ? 'Generating…'
            : hasContent
              ? `Regenerate ${mode === 'flashcards' ? 'flashcards' : 'quiz'}`
              : `Generate ${mode === 'flashcards' ? 'flashcards' : 'quiz'}`}
        </button>
      </div>

      {error !== null && (
        <p className="study__error" role="alert">
          {error}
        </p>
      )}
      {pending && (
        <p className="study__pending" role="status">
          {mode === 'flashcards' ? 'Writing flashcards…' : 'Writing quiz questions…'}
        </p>
      )}
      {emptyResult && (
        <p className="study__empty" role="status">
          No study materials could be generated from this summary. Try re-summarizing with a more
          detailed length, then generate again.
        </p>
      )}

      {mode === 'flashcards' && flashcards !== null && flashcards.length > 0 && (
        <FlashcardDeck cards={flashcards} />
      )}
      {mode === 'quiz' && quiz !== null && quiz.length > 0 && <QuizRunner questions={quiz} />}
    </div>
  );
}

function FlashcardDeck({ cards }: { readonly cards: readonly Flashcard[] }) {
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  return (
    <ul className="study__cards">
      {cards.map((card, index) => (
        <li key={`${card.pageStart}-${index}`} className="study__card">
          <button
            type="button"
            className="study__card-button"
            aria-expanded={revealed.has(index)}
            onClick={() =>
              setRevealed((current) => {
                const next = new Set(current);
                if (next.has(index)) next.delete(index);
                else next.add(index);
                return next;
              })
            }
          >
            <span className="study__question">{card.question}</span>
            {revealed.has(index) ? (
              <span className="study__answer">{card.answer}</span>
            ) : (
              <span className="study__reveal-hint">Click to reveal the answer</span>
            )}
            <span className="study__pages">
              [pages {card.pageStart}–{card.pageEnd}]
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function QuizRunner({ questions }: { readonly questions: readonly QuizQuestion[] }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const answered = Object.keys(answers).length;
  const correct = questions.reduce(
    (count, question, index) => count + (answers[index] === question.correctIndex ? 1 : 0),
    0,
  );

  return (
    <div className="study__quiz">
      {answered === questions.length && (
        <p className="study__score" role="status">
          You answered {correct} of {questions.length} correctly.
        </p>
      )}
      <ol className="study__questions">
        {questions.map((question, index) => {
          const chosen = answers[index];
          const isAnswered = chosen !== undefined;
          return (
            <li key={`${question.pageStart}-${index}`} className="study__question">
              <p>{question.question}</p>
              <div className="study__options">
                {question.options.map((option, optionIndex) => {
                  const state = !isAnswered
                    ? 'study__option'
                    : optionIndex === question.correctIndex
                      ? 'study__option study__option--correct'
                      : optionIndex === chosen
                        ? 'study__option study__option--wrong'
                        : 'study__option';
                  return (
                    <button
                      key={optionIndex}
                      type="button"
                      className={state}
                      disabled={isAnswered}
                      aria-pressed={isAnswered && chosen === optionIndex}
                      onClick={() => setAnswers((current) => ({ ...current, [index]: optionIndex }))}
                    >
                      {option.text}
                    </button>
                  );
                })}
              </div>
              {isAnswered && (
                <p className="study__pages">
                  Source: [pages {question.pageStart}–{question.pageEnd}]
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
