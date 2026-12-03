import { useState } from 'react';
import { DropZone } from './components/DropZone';
import { SummaryView } from './components/SummaryView';
import { extractPdf } from './lib/extraction/extract';
import { summarizeDocument } from './lib/pipeline';
import { StubSummaryProvider } from './lib/providers/stubProvider';
import type { DocumentSummary } from './lib/providers/provider';

type AppState =
  | { phase: 'idle' }
  | { phase: 'processing'; label: string }
  | { phase: 'done'; summary: DocumentSummary }
  | { phase: 'error'; message: string };

export default function App() {
  const [state, setState] = useState<AppState>({ phase: 'idle' });

  const handleError = (message: string): void => setState({ phase: 'error', message });

  const handleFile = (file: File): void => {
    setState({ phase: 'processing', label: 'Extracting text…' });
    void processFile(file).catch((error: unknown) => {
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : 'Something went wrong. Please try again.',
      });
    });
  };

  const processFile = async (file: File): Promise<void> => {
    const pages = await extractPdf(file, (update) => {
      setState({ phase: 'processing', label: `Extracting page ${update.page} of ${update.total}…` });
    });

    if (pages.every((page) => page.text.trim().length === 0)) {
      setState({
        phase: 'error',
        message:
          'No readable text was found — this looks like a scanned PDF. OCR for scanned pages arrives in a later release.',
      });
      return;
    }

    setState({ phase: 'processing', label: 'Summarizing…' });
    const summary = await summarizeDocument(pages, new StubSummaryProvider());
    setState({ phase: 'done', summary });
  };

  return (
    <main className="app">
      <h1>PDF Summarizer AI</h1>
      <p className="app__tagline">Private, in-browser PDF summaries.</p>

      {state.phase === 'idle' && <DropZone onFile={handleFile} onError={handleError} />}

      {state.phase === 'processing' && (
        <div className="processing" role="status">
          <p>{state.label}</p>
        </div>
      )}

      {state.phase === 'done' && (
        <>
          <button type="button" onClick={() => setState({ phase: 'idle' })}>
            Summarize another PDF
          </button>
          <SummaryView summary={state.summary} />
        </>
      )}

      {state.phase === 'error' && (
        <div className="error" role="alert">
          <p>{state.message}</p>
          <button type="button" onClick={() => setState({ phase: 'idle' })}>
            Try another PDF
          </button>
        </div>
      )}
    </main>
  );
}
