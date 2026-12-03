import { useMemo, useReducer, useState } from 'react';
import { BatchSidebar } from './components/BatchSidebar';
import { ChatView } from './components/ChatView';
import { DropZone } from './components/DropZone';
import { PageReader } from './components/PageReader';
import { SettingsScreen } from './components/SettingsScreen';
import { SummaryView } from './components/SummaryView';
import { createAiProvider, type AiProvider, type AiSettings } from './lib/aiConfig';
import {
  batchReducer,
  initialBatchState,
  nextDocumentId,
  selectedDocument,
} from './lib/batch/batch';
import { chunkPages } from './lib/chunking/chunk';
import { extractPdf } from './lib/extraction/extract';
import { toUserMessage } from './lib/errors';
import { summarizeDocument } from './lib/pipeline';

type Tab = 'summary' | 'chat';

export default function App() {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [batch, dispatch] = useReducer(batchReducer, initialBatchState);
  const [tab, setTab] = useState<Tab>('summary');
  const [activePage, setActivePage] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Recreated only when settings change; a stable provider keeps chat history valid.
  const provider: AiProvider | null = useMemo(
    () => (settings ? createAiProvider(settings) : null),
    [settings],
  );

  const selected = selectedDocument(batch);

  const handleFiles = (files: readonly File[]): void => {
    for (const file of files) {
      const id = nextDocumentId();
      dispatch({ type: 'document-added', id, name: file.name });
      void processDocument(id, file);
    }
  };

  const processDocument = async (id: string, file: File): Promise<void> => {
    if (!provider) return;
    try {
      dispatch({ type: 'document-status', id, status: 'extracting', progressLabel: 'Extracting…' });
      const pages = await extractPdf(file, (update) => {
        dispatch({
          type: 'document-status',
          id,
          status: 'extracting',
          progressLabel: `Extracting page ${update.page} of ${update.total}…`,
        });
      });

      if (pages.every((page) => page.text.trim().length === 0)) {
        dispatch({
          type: 'document-failed',
          id,
          error:
            'No readable text was found — this looks like a scanned PDF. OCR for scanned pages arrives in a later release.',
        });
        return;
      }

      dispatch({ type: 'document-status', id, status: 'summarizing', progressLabel: 'Summarizing…' });
      const summary = await summarizeDocument(pages, provider, {
        onProgress: (progress) => {
          dispatch({
            type: 'document-status',
            id,
            status: 'summarizing',
            progressLabel: `Summarizing section ${progress.completed + 1} of ${progress.total}…`,
          });
        },
      });
      dispatch({ type: 'document-ready', id, pages, summary });
      dispatch({ type: 'document-selected', id });
    } catch (error: unknown) {
      // toUserMessage guarantees non-empty text, matching the PR1 error-path pattern.
      dispatch({ type: 'document-failed', id, error: toUserMessage(error) });
    }
  };

  // A citation click highlights the page in the reader panel below; the
  // reader is visible in both tabs, so stay where the user is.
  const selectPage = (page: number): void => setActivePage(page);

  return (
    <main className="app">
      <header className="app__header">
        <div>
          <h1>PDF Summarizer AI</h1>
          <p className="app__tagline">Private, in-browser PDF summaries.</p>
        </div>
        {settings && (
          <button
            type="button"
            className="app__mode"
            title="Change the AI mode"
            onClick={() => {
              // Settings are memory-only by design; changing them starts a fresh session.
              setSettings(null);
            }}
          >
            AI mode
          </button>
        )}
      </header>

      {settings === null || provider === null ? (
        <SettingsScreen onComplete={setSettings} />
      ) : (
        <div className="workspace">
          <BatchSidebar
            state={batch}
            onSelect={(id) => {
              dispatch({ type: 'document-selected', id });
              setTab('summary');
              setActivePage(null);
            }}
            onRemove={(id) => {
              dispatch({ type: 'document-removed', id });
              setActivePage(null);
            }}
            onAddFiles={handleFiles}
          />

          <div className="workspace__main">
            {notice !== null ? (
              <div className="error" role="alert">
                <p>{notice}</p>
                <button type="button" onClick={() => setNotice(null)}>
                  Dismiss
                </button>
              </div>
            ) : selected === undefined ? (
              <DropZone onFiles={handleFiles} onError={setNotice} />
            ) : selected.status === 'ready' && selected.summary !== undefined ? (
              <>
                <div className="tabs" role="tablist" aria-label="Document views">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'summary'}
                    className={tab === 'summary' ? 'tabs__tab tabs__tab--active' : 'tabs__tab'}
                    onClick={() => setTab('summary')}
                  >
                    Summary
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'chat'}
                    className={tab === 'chat' ? 'tabs__tab tabs__tab--active' : 'tabs__tab'}
                    onClick={() => setTab('chat')}
                  >
                    Chat
                  </button>
                </div>
                {tab === 'summary' ? (
                  <SummaryView summary={selected.summary} />
                ) : (
                  <ChatView
                    provider={provider}
                    chunks={chunkPages(selected.pages)}
                    onSelectPage={selectPage}
                  />
                )}
                <PageReader pages={selected.pages} activePage={activePage} onSelectPage={setActivePage} />
              </>
            ) : selected.status === 'error' ? (
              <div className="error" role="alert">
                <p>{selected.error}</p>
              </div>
            ) : (
              <div className="processing" role="status">
                <p>{selected.progressLabel || 'Working…'}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
