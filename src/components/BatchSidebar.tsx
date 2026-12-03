import type { BatchState } from '../lib/batch/batch';

interface BatchSidebarProps {
  readonly state: BatchState;
  readonly onSelect: (id: string) => void;
  readonly onRemove: (id: string) => void;
  readonly onAddFiles: (files: readonly File[]) => void;
}

/**
 * Document switcher for batch mode: one row per document with its live
 * status, plus the add-PDF control. Statuses mirror the batch reducer.
 */
export function BatchSidebar({ state, onSelect, onRemove, onAddFiles }: BatchSidebarProps) {
  return (
    <nav className="sidebar" aria-label="Documents in this session">
      <ul className="sidebar__list">
        {state.documents.map((doc) => (
          <li key={doc.id}>
            <button
              type="button"
              className={`sidebar__item${doc.id === state.selectedId ? ' sidebar__item--active' : ''}`}
              onClick={() => onSelect(doc.id)}
            >
              <span className="sidebar__name">{doc.name}</span>
              <span className={`sidebar__status sidebar__status--${doc.status}`}>
                {statusLabel(doc.status, doc.progressLabel)}
              </span>
            </button>
            <button
              type="button"
              className="sidebar__remove"
              aria-label={`Remove ${doc.name}`}
              onClick={() => onRemove(doc.id)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <label className="sidebar__add">
        + Add PDF
        <input
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={(event) => {
            onAddFiles(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
      </label>
    </nav>
  );
}

function statusLabel(status: string, progressLabel: string): string {
  switch (status) {
    case 'queued':
      return 'Queued';
    case 'extracting':
    case 'summarizing':
    case 'ocr':
      return progressLabel.length > 0 ? progressLabel : 'Working…';
    case 'ready':
      return 'Ready';
    case 'error':
      return 'Failed';
    default:
      return status;
  }
}
