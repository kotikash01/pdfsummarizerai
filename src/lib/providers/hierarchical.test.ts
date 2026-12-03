import { describe, expect, it, vi } from 'vitest';
import {
  citedPages,
  parseChunkSummary,
  parseCombinedSummary,
  summarizeHierarchically,
} from './hierarchical';
import type { SummaryRequest } from './provider';
import type { Chunk } from '../types';

function chunk(id: string, pageStart: number, pageEnd: number, text = `text of ${id}`): Chunk {
  return { id, pageStart, pageEnd, text };
}

function request(chunks: Chunk[], length: SummaryRequest['length'] = 'balanced'): SummaryRequest {
  return { chunks, length, tone: 'neutral' };
}

describe('summarizeHierarchically', () => {
  it('summarizes each chunk with its page range, then combines', async () => {
    const prompts: string[] = [];
    const callLlm = vi.fn(async (prompt: string) => {
      prompts.push(prompt);
      if (prompt.includes('SECTION 1:')) {
        return 'EXECUTIVE: Everything fell apart. [pages 1–2]\nPOINTS:\n- Point one\n- Point two';
      }
      return 'TITLE: Numbers\nRevenue collapsed [pages 1–2].';
    });

    const result = await summarizeHierarchically(request([chunk('c1', 1, 2)]), callLlm);

    expect(callLlm).toHaveBeenCalledTimes(2);
    expect(prompts[0]).toContain('[pages 1–2]');
    expect(prompts[0]).toContain('text of c1');
    expect(prompts[1]).toContain('SECTION 1:');

    expect(result.executiveSummary).toContain('Everything fell apart');
    expect(result.keyPoints).toEqual(['Point one', 'Point two']);
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0].title).toBe('Numbers');
    expect(result.sections[0].summary).toContain('[pages 1–2]');
  });

  it('reports chunk and combine progress', async () => {
    const onProgress = vi.fn();
    const callLlm = async (): Promise<string> => 'TITLE: T\nBody [pages 1–3].';
    await summarizeHierarchically(request([chunk('c1', 1, 3)]), callLlm, onProgress);
    expect(onProgress).toHaveBeenCalledWith({ phase: 'chunk', completed: 0, total: 1 });
    expect(onProgress).toHaveBeenCalledWith({ phase: 'combine', completed: 1, total: 1 });
  });

  it('re-attaches the chunk page range when the model dropped its citation', async () => {
    const callLlm = async (prompt: string): Promise<string> =>
      prompt.includes('SECTION 1:')
        ? 'EXECUTIVE: Short.\nPOINTS:\n- One'
        : 'TITLE: T\nNo citation survived.';
    const result = await summarizeHierarchically(request([chunk('c1', 4, 6)]), callLlm);
    expect(result.sections[0].summary).toContain('[pages 4–6]');
  });

  it('returns an empty-shape summary for a zero-chunk document', async () => {
    const callLlm = vi.fn(async (): Promise<string> => '');
    const result = await summarizeHierarchically(request([]), callLlm);
    expect(callLlm).not.toHaveBeenCalled();
    expect(result.executiveSummary).toContain('no extractable text');
    expect(result.sections).toEqual([]);
  });

  it('collects cited pages across executive summary, points, and sections', () => {
    const pages = citedPages({
      executiveSummary: 'Start [pages 1–2]',
      keyPoints: ['Point [pages 3]'],
      sections: [{ title: 'S', pageStart: 1, pageEnd: 2, summary: 'Body [pages 2–3] [pages 1–2]' }],
    });
    expect(pages).toEqual([
      { pageStart: 1, pageEnd: 2 },
      { pageStart: 3, pageEnd: 3 },
      { pageStart: 2, pageEnd: 3 },
    ]);
  });
});

describe('parseChunkSummary', () => {
  it('reads the TITLE line and keeps the citation in the body', () => {
    const parsed = parseChunkSummary('TITLE: Costs\nSpending rose [pages 2–3].', 2, 3);
    expect(parsed.title).toBe('Costs');
    expect(parsed.summary).toBe('Spending rose [pages 2–3].');
  });

  it('falls back to the raw text and injects the chunk range', () => {
    const parsed = parseChunkSummary('Just a paragraph with no format.', 5, 8);
    expect(parsed.title).toBe('');
    expect(parsed.summary).toBe('Just a paragraph with no format. [pages 5–8]');
  });
});

describe('parseCombinedSummary', () => {
  it('extracts the executive summary and bullet points', () => {
    const parsed = parseCombinedSummary(
      'EXECUTIVE: The year was difficult. [pages 1–2]\nPOINTS:\n- One\n- Two\n- Three',
    );
    expect(parsed.executiveSummary).toBe('The year was difficult. [pages 1–2]');
    expect(parsed.keyPoints).toEqual(['One', 'Two', 'Three']);
  });

  it('caps key points at five and tolerates missing sections', () => {
    const parsed = parseCombinedSummary('EXECUTIVE: Only this.');
    expect(parsed.keyPoints).toEqual([]);
    const capped = parseCombinedSummary(
      'EXECUTIVE: X\nPOINTS:\n- 1\n- 2\n- 3\n- 4\n- 5\n- 6\n- 7',
    );
    expect(capped.keyPoints).toHaveLength(5);
  });

  it('never produces an empty executive summary', () => {
    const parsed = parseCombinedSummary('POINTS:\n- orphan');
    expect(parsed.executiveSummary).toContain('no extractable text');
  });
});
