import { describe, expect, it } from 'vitest';
import { MockSummaryProvider, cannedSummaryFor } from './mockProvider';
import { StubSummaryProvider } from './stubProvider';
import { summarizeDocument } from '../pipeline';
import type { Chunk, PageText } from '../types';
import type { DocumentSummary, SummaryProvider } from './provider';

function chunk(id: string, pageStart: number, pageEnd: number, text: string): Chunk {
  return { id, pageStart, pageEnd, text };
}

describe('MockSummaryProvider (interface mock)', () => {
  it('satisfies the SummaryProvider interface', () => {
    const provider: SummaryProvider = new MockSummaryProvider();
    expect(provider.name).toBe('mock');
  });

  it('records the request the pipeline passes through, with chunks intact', async () => {
    const provider = new MockSummaryProvider();
    const pages: PageText[] = [
      { pageNumber: 1, text: 'First page of body text for the summarizer.' },
      { pageNumber: 2, text: 'Second page of body text for the summarizer.' },
    ];

    await summarizeDocument(pages, provider, { length: 'detailed', tone: 'executive' });

    expect(provider.requests).toHaveLength(1);
    const request = provider.requests[0];
    expect(request.length).toBe('detailed');
    expect(request.tone).toBe('executive');
    expect(request.chunks.length).toBeGreaterThanOrEqual(1);
    expect(request.chunks[0].pageStart).toBe(1);
  });

  it('reports chunk and combine progress in order', async () => {
    const provider = new MockSummaryProvider();
    const phases: string[] = [];
    const chunks = [chunk('chunk-1', 1, 1, 'Text.')];

    await provider.summarize({ chunks, length: 'brief', tone: 'neutral' }, (progress) => {
      phases.push(progress.phase);
    });

    expect(phases).toEqual(['chunk', 'combine']);
  });

  it('returns the canned response by default and scripted responses when given', async () => {
    const chunks = [chunk('chunk-1', 1, 2, 'Body text.')];
    const scripted: DocumentSummary = {
      executiveSummary: 'Scripted.',
      keyPoints: ['one'],
      sections: [],
    };

    expect(await new MockSummaryProvider().summarize({ chunks, length: 'brief', tone: 'neutral' })).toEqual(
      CANNED,
    );
    expect(
      await new MockSummaryProvider(() => scripted).summarize({ chunks, length: 'brief', tone: 'neutral' }),
    ).toEqual(scripted);
  });

  it('derives sections from chunks via cannedSummaryFor', () => {
    const summary = cannedSummaryFor([chunk('chunk-1', 3, 4, 'Text.')]);
    expect(summary.sections[0]).toMatchObject({ pageStart: 3, pageEnd: 4 });
  });
});

const CANNED: DocumentSummary = {
  executiveSummary: 'Canned executive summary.',
  keyPoints: ['Key point one', 'Key point two'],
  sections: [],
};

describe('StubSummaryProvider', () => {
  it('cites the page range of every section', async () => {
    const provider = new StubSummaryProvider();
    const chunks = [chunk('chunk-1', 1, 1, 'The company doubled revenue. Profits rose.'), chunk('chunk-2', 2, 3, 'Costs declined steadily.')];

    const summary = await provider.summarize({ chunks, length: 'balanced', tone: 'neutral' });

    expect(summary.sections).toHaveLength(2);
    expect(summary.sections[0].summary).toContain('[pages 1–1]');
    expect(summary.sections[1].summary).toContain('[pages 2–3]');
  });

  it('summarizes an empty document without throwing', async () => {
    const summary = await new StubSummaryProvider().summarize({
      chunks: [],
      length: 'brief',
      tone: 'neutral',
    });
    expect(summary.executiveSummary).toContain('no extractable text');
  });
});
