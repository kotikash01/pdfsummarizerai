import type { DocumentSummary } from '../lib/providers/provider';

interface SummaryViewProps {
  readonly summary: DocumentSummary;
}

/** Renders the executive summary, key points, and per-section breakdowns. */
export function SummaryView({ summary }: SummaryViewProps) {
  return (
    <div className="summary">
      <section aria-labelledby="summary-executive">
        <h2 id="summary-executive">Executive summary</h2>
        <p>{summary.executiveSummary}</p>
      </section>

      <section aria-labelledby="summary-key-points">
        <h2 id="summary-key-points">Key points</h2>
        {summary.keyPoints.length === 0 ? (
          <p className="summary__empty">No key points were detected in this document.</p>
        ) : (
          <ul>
            {summary.keyPoints.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="summary-sections">
        <h2 id="summary-sections">Sections</h2>
        {summary.sections.length === 0 ? (
          <p className="summary__empty">No sections were detected in this document.</p>
        ) : (
          summary.sections.map((section) => (
            <article key={`${section.pageStart}-${section.pageEnd}-${section.title}`} className="summary__section">
              <h3>
                {section.title} <span className="summary__pages">[pages {section.pageStart}–{section.pageEnd}]</span>
              </h3>
              <p>{section.summary}</p>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
