import { describe, expect, it } from 'vitest';
import { batchReducer, initialBatchState, nextDocumentId, selectedDocument } from './batch';
import type { BatchState } from './batch';
import type { DocumentSummary } from '../providers/provider';

const summary: DocumentSummary = { executiveSummary: 'x', keyPoints: [], sections: [] };

function stateWithTwoDocs(): BatchState {
  let state = batchReducer(initialBatchState, { type: 'document-added', id: 'a', name: 'A.pdf' });
  state = batchReducer(state, { type: 'document-added', id: 'b', name: 'B.pdf' });
  return state;
}

describe('batchReducer', () => {
  it('adds documents and selects the first', () => {
    const state = stateWithTwoDocs();
    expect(state.documents.map((doc) => doc.id)).toEqual(['a', 'b']);
    expect(state.selectedId).toBe('a');
  });

  it('ignores duplicate adds', () => {
    const state = batchReducer(initialBatchState, { type: 'document-added', id: 'a', name: 'A.pdf' });
    const again = batchReducer(state, { type: 'document-added', id: 'a', name: 'A.pdf' });
    expect(again.documents).toHaveLength(1);
  });

  it('tracks per-document status and progress labels', () => {
    const state = batchReducer(stateWithTwoDocs(), {
      type: 'document-status',
      id: 'b',
      status: 'extracting',
      progressLabel: 'Extracting page 2 of 9…',
    });
    const docB = state.documents.find((doc) => doc.id === 'b');
    expect(docB?.status).toBe('extracting');
    expect(docB?.progressLabel).toBe('Extracting page 2 of 9…');
    expect(state.documents.find((doc) => doc.id === 'a')?.status).toBe('queued');
  });

  it('stores pages and summary on ready and clears errors', () => {
    let state = batchReducer(stateWithTwoDocs(), {
      type: 'document-failed',
      id: 'a',
      error: 'boom',
    });
    state = batchReducer(state, { type: 'document-ready', id: 'a', pages: [], summary });
    const docA = state.documents.find((doc) => doc.id === 'a');
    expect(docA?.status).toBe('ready');
    expect(docA?.summary).toBe(summary);
    expect(docA?.error).toBeUndefined();
  });

  it('never records an empty error message', () => {
    const state = batchReducer(stateWithTwoDocs(), { type: 'document-failed', id: 'a', error: '' });
    expect(state.documents[0].error).toBe('Something went wrong while processing this document.');
  });

  it('moves selection to the last remaining document after removal', () => {
    let state = batchReducer(stateWithTwoDocs(), { type: 'document-selected', id: 'b' });
    state = batchReducer(state, { type: 'document-removed', id: 'b' });
    expect(state.selectedId).toBe('a');
    state = batchReducer(state, { type: 'document-removed', id: 'a' });
    expect(state.selectedId).toBeNull();
    expect(state.documents).toHaveLength(0);
  });

  it('refuses to select or update documents that do not exist', () => {
    const state = batchReducer(initialBatchState, { type: 'document-selected', id: 'ghost' });
    expect(state.selectedId).toBeNull();
    const updated = batchReducer(stateWithTwoDocs(), {
      type: 'document-status',
      id: 'ghost',
      status: 'ready',
    });
    expect(updated.documents).toHaveLength(2);
  });
});

describe('nextDocumentId', () => {
  it('produces unique ids', () => {
    const seen = new Set([nextDocumentId(), nextDocumentId(), nextDocumentId()]);
    expect(seen.size).toBe(3);
  });
});

describe('selectedDocument', () => {
  it('returns the selected document', () => {
    const state = stateWithTwoDocs();
    expect(selectedDocument(state)?.id).toBe('a');
    expect(selectedDocument({ documents: state.documents, selectedId: null })).toBeUndefined();
  });
});
