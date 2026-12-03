import type { PageText } from '../lib/types';

interface PageReaderProps {
  readonly pages: readonly PageText[];
  readonly activePage: number | null;
  readonly onSelectPage: (page: number) => void;
}

/**
 * Extracted-text reader. A citation click in chat or the summary sets the
 * active page; that page's text renders highlighted so the source of an
 * answer is one glance away.
 */
export function PageReader({ pages, activePage, onSelectPage }: PageReaderProps) {
  const active = pages.find((page) => page.pageNumber === activePage);

  return (
    <aside className="reader" aria-label="Extracted page text">
      <h2 className="reader__title">Source page</h2>
      {pages.length === 0 ? (
        <p className="reader__empty">Page text appears here once a document is processed.</p>
      ) : (
        <>
          <div className="reader__pages" role="tablist" aria-label="Choose a page">
            {pages.map((page) => (
              <button
                key={page.pageNumber}
                type="button"
                role="tab"
                aria-selected={page.pageNumber === activePage}
                className={`reader__page${page.pageNumber === activePage ? ' reader__page--active' : ''}`}
                onClick={() => onSelectPage(page.pageNumber)}
              >
                {page.pageNumber}
              </button>
            ))}
          </div>
          <p className="reader__text" data-active={active !== undefined}>
            {active ? (
              <mark>{active.text || '(This page has no extractable text.)'}</mark>
            ) : (
              'Click a [pages N–M] citation to highlight the page it came from.'
            )}
          </p>
        </>
      )}
    </aside>
  );
}
