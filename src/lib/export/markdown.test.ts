import { describe, expect, it } from 'vitest';
import { markdownFileName, summaryToMarkdown } from './markdown';
import type { DocumentSummary } from '../providers/provider';

const SUMMARY: DocumentSummary = {
  executiveSummary: 'The report recommends action. [pages 1–2]',
  keyPoints: ['Point one [pages 1–2]', 'Point two [pages 3–3]'],
  sections: [
    { title: 'Background', pageStart: 1, pageEnd: 2, summary: 'Context [pages 1–2]' },
    { title: 'Findings', pageStart: 3, pageEnd: 3, summary: 'Findings [pages 3–3]' },
  ],
};

describe('summaryToMarkdown', () => {
  it('produces the expected structure: title, executive, bullets, sections with page ranges', () => {
    const markdown = summaryToMarkdown({ documentName: 'report.pdf', summary: SUMMARY });
    const lines = markdown.split('\n');
    expect(lines[0]).toBe('# report');
    expect(markdown).toContain('## Executive summary');
    expect(markdown).toContain('## Key points');
    expect(markdown).toContain('- Point one [pages 1–2]');
    expect(markdown).toContain('### Background [pages 1–2]');
    expect(markdown).toContain('### Findings [pages 3–3]');
    expect(markdown.endsWith('\n')).toBe(true);
  });

  it('includes the OCR notice as a blockquote when given', () => {
    const markdown = summaryToMarkdown({
      documentName: 'scan.pdf',
      summary: SUMMARY,
      notice: 'Pages 2–3 were read with OCR.',
    });
    expect(markdown).toContain('> Pages 2–3 were read with OCR.');
  });

  it('includes the language label when the summary is a translation', () => {
    const markdown = summaryToMarkdown({
      documentName: 'report.pdf',
      summary: SUMMARY,
      language: 'Spanish',
    });
    expect(markdown).toContain('Translated to Spanish');
  });

  it('renders explicit empty states instead of blank sections', () => {
    const markdown = summaryToMarkdown({
      documentName: 'empty.pdf',
      summary: { executiveSummary: 'Nothing here.', keyPoints: [], sections: [] },
    });
    expect(markdown).toContain('No key points were detected');
    expect(markdown).toContain('No sections were detected');
  });
});

describe('markdownFileName', () => {
  it('mirrors the document name with an .md extension', () => {
    expect(markdownFileName('report.pdf')).toBe('report.md');
    expect(markdownFileName('REPORT.PDF')).toBe('REPORT.md');
    expect(markdownFileName('')).toBe('summary.md');
  });
});
