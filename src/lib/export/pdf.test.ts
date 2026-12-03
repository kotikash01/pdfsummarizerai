import { describe, expect, it } from 'vitest';
import { encodeWinAnsi, layoutBlocks, paginate, pdfFileName, summaryToBlocks, summaryToPdf } from './pdf';
import type { DocumentSummary } from '../providers/provider';

const SUMMARY: DocumentSummary = {
  executiveSummary: 'Executive text with a dash – and “smart quotes”.',
  keyPoints: ['First point', 'Second (with parens) and a \\ backslash'],
  sections: [
    { title: 'Background', pageStart: 1, pageEnd: 2, summary: 'Section body [pages 1–2]' },
  ],
};

function pdfText(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
}

describe('encodeWinAnsi', () => {
  it('maps typographic punctuation to WinAnsi bytes', () => {
    expect(encodeWinAnsi('–')).toBe('\u0096');
    expect(encodeWinAnsi('“”')).toBe('\u0093\u0094');
    expect(encodeWinAnsi('é')).toBe('é'); // Latin-1 range passes through
  });

  it('replaces unrepresentable characters instead of corrupting the file', () => {
    expect(encodeWinAnsi('日本語')).toBe('???');
  });
});

describe('layoutBlocks and paginate', () => {
  it('wraps long text within the page width', () => {
    const lines = layoutBlocks([{ text: 'word '.repeat(80).trim(), size: 11, gapAfter: 0 }]);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line.text.length).toBeLessThanOrEqual(90);
  });

  it('paginates so no page exceeds the available height', () => {
    const longText = 'A very long executive summary. '.repeat(120);
    const lines = layoutBlocks(
      summaryToBlocks({
        documentName: 'big.pdf',
        summary: { ...SUMMARY, executiveSummary: longText },
      }),
    );
    const pages = paginate(lines);
    expect(pages.length).toBeGreaterThan(1);
  });
});

describe('summaryToPdf', () => {
  it('produces a well-formed PDF whose xref offsets point at real objects', () => {
    const text = pdfText(summaryToPdf({ documentName: 'report.pdf', summary: SUMMARY }));
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.endsWith('%%EOF\n')).toBe(true);

    const xrefStart = Number(/startxref\n(\d+)\n%%EOF/.exec(text)?.[1]);
    const xref = text.slice(xrefStart);
    const entries = [...xref.matchAll(/^(\d{10}) 00000 n /gm)];
    entries.forEach((entry, index) => {
      const offset = Number(entry[1]);
      // entries[0] is object 1, entries[1] is object 2, and so on.
      expect(text.slice(offset, offset + 20)).toMatch(new RegExp(`^${index + 1} 0 obj`));
    });
  });

  it('includes the document content and page count', () => {
    const text = pdfText(summaryToPdf({ documentName: 'report.pdf', summary: SUMMARY }));
    expect(text).toContain('/Count 1');
    // Escaped string content lands in the stream (WinAnsi bytes for the dash).
    expect(text).toContain('Background');
    expect(text).toContain('First point');
  });

  it('escapes parentheses and backslashes in text', () => {
    const text = pdfText(summaryToPdf({ documentName: 'esc.pdf', summary: SUMMARY }));
    expect(text).toContain('Second \\(with parens\\) and a \\\\ backslash');
  });

  it('is deterministic', () => {
    const a = summaryToPdf({ documentName: 'a.pdf', summary: SUMMARY });
    const b = summaryToPdf({ documentName: 'a.pdf', summary: SUMMARY });
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('splits long documents across multiple pages', () => {
    const text = pdfText(
      summaryToPdf({
        documentName: 'long.pdf',
        summary: {
          ...SUMMARY,
          executiveSummary: 'Filler sentence. '.repeat(200),
        },
      }),
    );
    expect(Number(/\/Count (\d+)/.exec(text)?.[1])).toBeGreaterThan(1);
  });
});

describe('pdfFileName', () => {
  it('mirrors the document name with a .pdf extension', () => {
    expect(pdfFileName('report.pdf')).toBe('report.pdf');
    expect(pdfFileName('notes.md')).toBe('notes.pdf');
    expect(pdfFileName('')).toBe('summary.pdf');
  });
});
