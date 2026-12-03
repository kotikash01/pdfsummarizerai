import type { DocumentSummary } from '../providers/provider';
import type { PageText } from '../types';

/** Lifecycle of one document in a batch session. */
export type DocumentStatus = 'queued' | 'extracting' | 'ocr' | 'summarizing' | 'ready' | 'error';

export interface BatchDocument {
  readonly id: string;
  readonly name: string;
  readonly status: DocumentStatus;
  readonly progressLabel: string;
  readonly pages: readonly PageText[];
  readonly summary?: DocumentSummary;
  /** Non-empty quality notice when OCR text reached the summary. */
  readonly ocrNotice?: string;
  readonly error?: string;
}

export interface BatchState {
  readonly documents: readonly BatchDocument[];
  readonly selectedId: string | null;
}

export type BatchEvent =
  | { type: 'document-added'; id: string; name: string }
  | { type: 'document-status'; id: string; status: DocumentStatus; progressLabel?: string }
  | { type: 'document-ready'; id: string; pages: readonly PageText[]; summary: DocumentSummary }
  | { type: 'document-ocr-notice'; id: string; notice: string }
  | { type: 'document-failed'; id: string; error: string }
  | { type: 'document-removed'; id: string }
  | { type: 'document-selected'; id: string };

export const initialBatchState: BatchState = { documents: [], selectedId: null };

let counter = 0;

/** Unique id for a new batch document (imported so the UI stays declarative). */
export function nextDocumentId(): string {
  counter += 1;
  return `doc-${counter}`;
}

/**
 * Pure reducer for the batch session: which documents exist, where each is
 * in its pipeline, and which one the reader is looking at. Selection never
 * points at a removed document.
 */
export function batchReducer(state: BatchState, event: BatchEvent): BatchState {
  switch (event.type) {
    case 'document-added': {
      if (state.documents.some((doc) => doc.id === event.id)) return state;
      const doc: BatchDocument = {
        id: event.id,
        name: event.name,
        status: 'queued',
        progressLabel: '',
        pages: [],
      };
      return {
        documents: [...state.documents, doc],
        selectedId: state.selectedId ?? doc.id,
      };
    }
    case 'document-status':
      return mapDocument(state, event.id, (doc) => ({
        ...doc,
        status: event.status,
        progressLabel: event.progressLabel ?? doc.progressLabel,
      }));
    case 'document-ready':
      return mapDocument(state, event.id, (doc) => ({
        ...doc,
        status: 'ready',
        progressLabel: '',
        pages: event.pages,
        summary: event.summary,
        error: undefined,
      }));
    case 'document-ocr-notice':
      return mapDocument(state, event.id, (doc) => ({
        ...doc,
        // Empty notices are dropped: a notice must never render as blank.
        ocrNotice: event.notice.trim().length > 0 ? event.notice.trim() : undefined,
      }));
    case 'document-failed':
      return mapDocument(state, event.id, (doc) => ({
        ...doc,
        status: 'error',
        progressLabel: '',
        error: nonEmpty(event.error, 'Something went wrong while processing this document.'),
      }));
    case 'document-removed': {
      const documents = state.documents.filter((doc) => doc.id !== event.id);
      const selectedId =
        state.selectedId === event.id ? (documents.at(-1)?.id ?? null) : state.selectedId;
      return { documents, selectedId };
    }
    case 'document-selected': {
      const exists = state.documents.some((doc) => doc.id === event.id);
      return exists ? { ...state, selectedId: event.id } : state;
    }
  }
}

export function selectedDocument(state: BatchState): BatchDocument | undefined {
  return state.documents.find((doc) => doc.id === state.selectedId);
}

function mapDocument(
  state: BatchState,
  id: string,
  update: (doc: BatchDocument) => BatchDocument,
): BatchState {
  const exists = state.documents.some((doc) => doc.id === id);
  if (!exists) return state;
  return { ...state, documents: state.documents.map((doc) => (doc.id === id ? update(doc) : doc)) };
}

function nonEmpty(value: string, fallback: string): string {
  return value.trim().length > 0 ? value : fallback;
}
