import { useState } from 'react';
import type { DocumentSummary } from '../lib/providers/provider';
import { TRANSLATION_LANGUAGES, translateSummary } from '../lib/translation/translate';
import type { TranslatedSummary } from '../lib/translation/translate';
import { toUserMessage } from '../lib/errors';

interface SummaryViewProps {
  readonly summary: DocumentSummary;
  /** Present when a real provider is active; enables the translation control. */
  readonly generate?: (prompt: string) => Promise<string>;
  /** Quality notice, e.g. the OCR notice, shown above the summary. */
  readonly notice?: string;
}

/**
 * Renders the executive summary, key points, and per-section breakdowns,
 * with an in-browser translation control when a provider can translate.
 */
export function SummaryView({ summary, generate, notice }: SummaryViewProps) {
  const [translation, setTranslation] = useState<TranslatedSummary | null>(null);
  const [language, setLanguage] = useState<string>(TRANSLATION_LANGUAGES[0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const translated = translation !== null;

  const doTranslate = (): void => {
    if (generate === undefined || pending) return;
    setPending(true);
    setError(null);
    translateSummary(summary, language as TranslatedSummary['language'], generate)
      .then(setTranslation)
      .catch((thrown: unknown) => setError(toUserMessage(thrown)))
      .finally(() => setPending(false));
  };

  const shown = translated ? translation : summary;

  return (
    <div className="summary">
      {notice !== undefined && notice.trim().length > 0 && (
        <p className="summary__notice" role="note">
          {notice}
        </p>
      )}

      {generate !== undefined && (
        <div className="summary__translate" aria-label="Translate the summary">
          <label className="controls__field">
            Translate to
            <select
              value={language}
              disabled={pending}
              onChange={(event) => setLanguage(event.target.value)}
            >
              {TRANSLATION_LANGUAGES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={pending} onClick={doTranslate}>
            {pending ? 'Translating…' : translated ? 'Translate again' : 'Translate'}
          </button>
          {translated && (
            <button
              type="button"
              className="summary__show-original"
              onClick={() => {
                setTranslation(null);
                setError(null);
              }}
            >
              Show original
            </button>
          )}
        </div>
      )}
      {error !== null && (
        <p className="summary__translate-error" role="alert">
          {error}
        </p>
      )}
      {translated && (
        <p className="summary__translated-note" role="status">
          Showing the {translation.language} translation.
        </p>
      )}

      <section aria-labelledby="summary-executive">
        <h2 id="summary-executive">Executive summary</h2>
        <p>{shown.executiveSummary}</p>
      </section>

      <section aria-labelledby="summary-key-points">
        <h2 id="summary-key-points">Key points</h2>
        {shown.keyPoints.length === 0 ? (
          <p className="summary__empty">No key points were detected in this document.</p>
        ) : (
          <ul>
            {shown.keyPoints.map((point, index) => (
              <li key={`${index}-${point}`}>{point}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="summary-sections">
        <h2 id="summary-sections">Sections</h2>
        {shown.sections.length === 0 ? (
          <p className="summary__empty">No sections were detected in this document.</p>
        ) : (
          shown.sections.map((section) => (
            <article key={`${section.pageStart}-${section.pageEnd}-${section.title}`} className="summary__section">
              <h3>
                {section.title}{' '}
                <span className="summary__pages">
                  [pages {section.pageStart}–{section.pageEnd}]
                </span>
              </h3>
              <p>{section.summary}</p>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
