import { useState } from 'react';
import { markdownFileName, summaryToMarkdown } from '../lib/export/markdown';
import { pdfFileName, summaryToPdf } from '../lib/export/pdf';
import { toUserMessage } from '../lib/errors';
import type { DocumentSummary } from '../lib/providers/provider';

interface ExportViewProps {
  readonly documentName: string;
  readonly summary: DocumentSummary;
  readonly notice?: string;
  readonly language?: string;
}

/**
 * Export tab: download the summary as Markdown or PDF, or copy it to the
 * clipboard. Everything is generated locally in the browser.
 */
export function ExportView({ documentName, summary, notice, language }: ExportViewProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (label: string, action: () => void | Promise<void>): void => {
    setError(null);
    // Clipboard writes reject asynchronously; route everything through one
    // promise so no failure can escape as an unhandled rejection.
    Promise.resolve()
      .then(action)
      .then(() => setStatus(label))
      .catch((thrown: unknown) => {
        setStatus(null);
        setError(toUserMessage(thrown));
      });
  };

  const download = (bytes: BlobPart, fileName: string, type: string): void => {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.click();
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="export" aria-label="Export options">
      {notice !== undefined && notice.trim().length > 0 && (
        <p className="summary__notice" role="note">
          {notice}
        </p>
      )}
      <p className="export__hint">
        Exports are generated in your browser from the summary above — nothing is uploaded.
        {language ? ` The exported summary is the ${language} translation.` : ''}
      </p>
      <div className="export__actions">
        <button
          type="button"
          onClick={() =>
            run('Markdown downloaded.', () => {
              const markdown = summaryToMarkdown({ documentName, summary, notice, language });
              download(markdown, markdownFileName(documentName), 'text/markdown');
            })
          }
        >
          Download Markdown
        </button>
        <button
          type="button"
          onClick={() =>
            run('PDF downloaded.', () => {
              download(
                summaryToPdf({ documentName, summary, notice, language }),
                pdfFileName(documentName),
                'application/pdf',
              );
            })
          }
        >
          Download PDF
        </button>
        <button
          type="button"
          onClick={() =>
            run('Copied to clipboard.', () => {
              const markdown = summaryToMarkdown({ documentName, summary, notice, language });
              return navigator.clipboard.writeText(markdown).then(
                () => undefined,
                () => {
                  throw new Error(
                    'The browser refused clipboard access. Select the summary text and copy it manually.',
                  );
                },
              );
            })
          }
        >
          Copy summary
        </button>
      </div>
      {status !== null && (
        <p className="export__status" role="status">
          {status}
        </p>
      )}
      {error !== null && (
        <p className="export__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
