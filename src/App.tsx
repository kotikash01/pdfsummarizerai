import { useMemo, useReducer, useRef, useState } from 'react';
import { BatchSidebar } from './components/BatchSidebar';
import { ChatView } from './components/ChatView';
import { DropZone } from './components/DropZone';
import { ExportView } from './components/ExportView';
import { MindMapView } from './components/MindMapView';
import { PageReader } from './components/PageReader';
import { SettingsScreen } from './components/SettingsScreen';
import { StudyView } from './components/StudyView';
import { SummaryControls } from './components/SummaryControls';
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
import { mergeOcrPages, ocrQualityNotice, runOcr } from './lib/ocr/ocr';
import { pagesNeedingOcr } from './lib/ocr/ocrTrigger';
import { createBrowserOcrDeps } from './lib/ocr/browserOcr';
import { summarizeDocument } from './lib/pipeline';
import type { SummaryLength, SummaryTone } from './lib/providers/provider';

type Tab = 'summary' | 'chat' | 'study' | 'mindmap' | 'export';

const TABS: readonly { readonly id: Tab; readonly label: string }[] = [
  { id: 'summary', label: 'Summary' },
  { id: 'chat', label: 'Chat' },
  { id: 'study', label: 'Study' },
  { id: 'mindmap', label: 'Mind Map' },
  { id: 'export', label: 'Export' },
];

export default function App() {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [batch, dispatch] = useReducer(batchReducer, initialBatchState);
  const [tab, setTab] = useState<Tab>('summary');
  const [activePage, setActivePage] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [summaryOptions, setSummaryOptions] = useState<{ length: SummaryLength; tone: SummaryTone }>({
    length: 'balanced',
    tone: 'neutral',
  });

  // OCR re-renders pages from the original file, so files stay in a ref keyed by document id.
  const filesRef = useRef(new Map<string, File>());

  // Recreated only when settings change; a stable provider keeps chat history valid.
  const provider: AiProvider | null = useMemo(
    () => (settings ? createAiProvider(settings) : null),
    [settings],
  );

  const selected = selectedDocument(batch);

  const handleFiles = (files: readonly File[]): void => {
    for (const file of files) {
      const id = nextDocumentId();
      filesRef.current.set(id, file);
      dispatch({ type: 'document-added', id, name: file.name });
      void processDocument(id, file);
    }
  };

  const summarizeInto = async (
    id: string,
    pages: readonly { pageNumber: number; text: string }[],
  ): Promise<void> => {
    if (!provider) return;
    dispatch({ type: 'document-status', id, status: 'summarizing', progressLabel: 'Summarizing…' });
    const summary = await summarizeDocument(pages, provider, {
      length: summaryOptions.length,
      tone: summaryOptions.tone,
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
  };

  const processDocument = async (id: string, file: File): Promise<void> => {
    if (!provider) return;
    try {
      dispatch({ type: 'document-status', id, status: 'extracting', progressLabel: 'Extracting…' });
      const extracted = await extractPdf(file, (update) => {
        dispatch({
          type: 'document-status',
          id,
          status: 'extracting',
          progressLabel: `Extracting page ${update.page} of ${update.total}…`,
        });
      });

      // Selective OCR: only pages with no or suspicious text layers, rendered
      // at 300 DPI and recognized by one reused Tesseract worker.
      const flagged = pagesNeedingOcr(extracted);
      let pages = extracted;
      if (flagged.length > 0) {
        dispatch({
          type: 'document-status',
          id,
          status: 'ocr',
          progressLabel: `Running OCR on ${flagged.length} page${flagged.length === 1 ? '' : 's'}…`,
        });
        const outcome = await runOcr(file, flagged, await createBrowserOcrDeps(), (update) => {
          dispatch({
            type: 'document-status',
            id,
            status: 'ocr',
            progressLabel: `Running OCR on page ${update.page} (of ${update.total})…`,
          });
        });
        pages = mergeOcrPages(extracted, outcome.pages);
        dispatch({ type: 'document-ocr-notice', id, notice: ocrQualityNotice(outcome) });
        // A fully unreadable document: nothing digital, nothing recognized.
        if (
          extracted.every((page) => page.text.trim().length === 0) &&
          outcome.pages.every((page) => page.text.trim().length === 0)
        ) {
          dispatch({
            type: 'document-failed',
            id,
            error:
              'No readable text was found, even with OCR. This PDF may be blank, encrypted beyond ' +
              'password protection, or a scan too poor to read — try a clearer copy of the file.',
          });
          return;
        }
      }

      await summarizeInto(id, pages);
    } catch (error: unknown) {
      // toUserMessage guarantees non-empty text, matching the PR1 error-path pattern.
      dispatch({ type: 'document-failed', id, error: toUserMessage(error) });
    }
  };

  // Length/tone changes re-summarize the open document from its stored pages.
  const handleSummaryOptions = (options: { length: SummaryLength; tone: SummaryTone }): void => {
    setSummaryOptions(options);
    if (!provider || selected === undefined || selected.status !== 'ready') return;
    void summarizeInto(selected.id, selected.pages).catch((error: unknown) => {
      dispatch({ type: 'document-failed', id: selected.id, error: toUserMessage(error) });
    });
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
              filesRef.current.delete(id);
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
                <SummaryControls
                  length={summaryOptions.length}
                  tone={summaryOptions.tone}
                  onChange={handleSummaryOptions}
                />
                <div className="tabs" role="tablist" aria-label="Document views">
                  {TABS.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      role="tab"
                      aria-selected={tab === entry.id}
                      className={tab === entry.id ? 'tabs__tab tabs__tab--active' : 'tabs__tab'}
                      onClick={() => setTab(entry.id)}
                    >
                      {entry.label}
                    </button>
                  ))}
                </div>
                {tab === 'summary' ? (
                  <SummaryView
                    summary={selected.summary}
                    generate={(prompt) => provider.generate(prompt)}
                    notice={selected.ocrNotice}
                  />
                ) : tab === 'chat' ? (
                  <ChatView
                    provider={provider}
                    chunks={chunkPages(selected.pages)}
                    onSelectPage={selectPage}
                  />
                ) : tab === 'study' ? (
                  <StudyView summary={selected.summary} generate={(prompt) => provider.generate(prompt)} />
                ) : tab === 'mindmap' ? (
                  <MindMapView summary={selected.summary} documentName={selected.name} />
                ) : (
                  <ExportView
                    documentName={selected.name}
                    summary={selected.summary}
                    notice={selected.ocrNotice}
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
