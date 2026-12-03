import type { MarkdownExportInput } from './markdown';

/**
 * Minimal, dependency-free PDF writer. Generates a text-only PDF entirely in
 * the browser: no server, no library. WinAnsi (Helvetica) only — characters
 * outside it are replaced with '?' (the Markdown export keeps full Unicode).
 */

const PAGE_WIDTH = 612; // US Letter, points
const PAGE_HEIGHT = 792;
const MARGIN = 72;
const LINE_HEIGHT_FACTOR = 1.35;
/** Conservative average Helvetica glyph width as a fraction of the font size. */
const AVG_CHAR_WIDTH = 0.52;

export interface PdfBlock {
  readonly text: string;
  readonly size: number;
  /** Extra vertical space after this block, in points. */
  readonly gapAfter: number;
}

/** Lays the summary out into typed blocks — pure, so layout rules are testable. */
export function summaryToBlocks(input: MarkdownExportInput): PdfBlock[] {
  const blocks: PdfBlock[] = [];
  const title = input.documentName.replace(/\.pdf$/i, '') || 'Summary';
  blocks.push({ text: title, size: 16, gapAfter: 6 });
  if (input.language) blocks.push({ text: `Translated to ${input.language}`, size: 10, gapAfter: 4 });
  if (input.notice) blocks.push({ text: `Note: ${input.notice}`, size: 10, gapAfter: 10 });

  blocks.push({ text: 'Executive summary', size: 13, gapAfter: 4 });
  blocks.push({ text: input.summary.executiveSummary.trim(), size: 11, gapAfter: 12 });

  blocks.push({ text: 'Key points', size: 13, gapAfter: 4 });
  if (input.summary.keyPoints.length === 0) {
    blocks.push({ text: 'No key points were detected in this document.', size: 11, gapAfter: 12 });
  } else {
    for (const point of input.summary.keyPoints) {
      blocks.push({ text: `• ${point.trim()}`, size: 11, gapAfter: 2 });
    }
    blocks[blocks.length - 1] = { ...blocks[blocks.length - 1], gapAfter: 12 };
  }

  blocks.push({ text: 'Sections', size: 13, gapAfter: 4 });
  if (input.summary.sections.length === 0) {
    blocks.push({ text: 'No sections were detected in this document.', size: 11, gapAfter: 0 });
  } else {
    for (const section of input.summary.sections) {
      blocks.push({
        text: `${section.title.trim()} [pages ${section.pageStart}–${section.pageEnd}]`,
        size: 11,
        gapAfter: 2,
      });
      blocks.push({ text: section.summary.trim(), size: 11, gapAfter: 10 });
    }
  }
  return blocks;
}

/** Wraps blocks into lines that fit the page; gapAfter lands as spaceBefore on the block's first line. */
export function layoutBlocks(
  blocks: readonly PdfBlock[],
  width = PAGE_WIDTH - 2 * MARGIN,
): { text: string; size: number; spaceBefore: number }[] {
  const lines: { text: string; size: number; spaceBefore: number }[] = [];
  for (const block of blocks) {
    const wrapped = wrapText(block.text, block.size, width);
    for (let index = 0; index < wrapped.length; index += 1) {
      lines.push({ text: wrapped[index], size: block.size, spaceBefore: index === 0 ? block.gapAfter : 0 });
    }
  }
  return lines;
}

function wrapText(text: string, size: number, width: number): string[] {
  const maxChars = Math.max(20, Math.floor(width / (size * AVG_CHAR_WIDTH)));
  const result: string[] = [];
  for (const paragraph of text.split('\n')) {
    const trimmed = paragraph.trim();
    if (trimmed.length === 0) {
      result.push('');
      continue;
    }
    let rest = trimmed;
    while (rest.length > maxChars) {
      let cut = rest.lastIndexOf(' ', maxChars);
      if (cut < maxChars / 2) cut = maxChars;
      result.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    result.push(rest);
  }
  return result;
}

/**
 * Encodes text for a WinAnsi (PDFDocEncoding-compatible subset) string.
 * Common typographic punctuation maps to its WinAnsi byte; anything the
 * encoding cannot represent becomes '?' rather than corrupting the file.
 */
export function encodeWinAnsi(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x80) {
      out += char;
    } else if (code >= 0xa0 && code <= 0xff) {
      out += char; // Latin-1 range is identical in WinAnsi
    } else if (WINANSI_MAP[char] !== undefined) {
      out += WINANSI_MAP[char];
    } else {
      out += '?';
    }
  }
  return out;
}

const WINANSI_MAP: Record<string, string> = {
  '‘': '\u0091',
  '’': '\u0092',
  '“': '\u0093',
  '”': '\u0094',
  '–': '\u0096',
  '—': '\u0097',
  '…': '\u0085',
  '€': '\u0080',
  '•': '\u0095',
  '™': '\u0099',
};

function escapePdfString(text: string): string {
  return encodeWinAnsi(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

interface PageContent {
  readonly lines: { text: string; size: number; spaceBefore?: number }[];
}

/** Groups laid-out lines into pages that fit the page height. */
export function paginate(
  lines: { text: string; size: number; spaceBefore?: number }[],
  height = PAGE_HEIGHT - 2 * MARGIN,
): PageContent[] {
  const pages: PageContent[] = [];
  let current: { text: string; size: number; spaceBefore?: number }[] = [];
  let used = 0;
  for (const line of lines) {
    const lineHeight = line.size * LINE_HEIGHT_FACTOR + (line.spaceBefore ?? 0);
    if (used + lineHeight > height && current.length > 0) {
      pages.push({ lines: current });
      current = [];
      used = 0;
    }
    current.push(line);
    used += lineHeight;
  }
  if (current.length > 0) pages.push({ lines: current });
  return pages.length > 0 ? pages : [{ lines: [] }];
}

function contentStream(page: PageContent): string {
  const operators: string[] = [];
  let y = PAGE_HEIGHT - MARGIN;
  let currentSize = -1;
  for (const line of page.lines) {
    y -= line.spaceBefore ?? 0;
    if (line.size !== currentSize) {
      operators.push(`/F1 ${line.size} Tf`);
      currentSize = line.size;
    }
    if (line.text.length === 0) {
      y -= line.size * LINE_HEIGHT_FACTOR;
      continue;
    }
    operators.push(`1 0 0 1 ${MARGIN} ${y.toFixed(2)} Tm (${escapePdfString(line.text)}) Tj`);
    y -= line.size * LINE_HEIGHT_FACTOR;
  }
  return `BT\n${operators.join('\n')}\nET`;
}

/**
 * Serializes the summary to a complete PDF file as bytes. Deterministic:
 * the same input always produces identical bytes, which the tests assert
 * via the xref table offsets.
 */
export function summaryToPdf(input: MarkdownExportInput): Uint8Array<ArrayBuffer> {
  const pages = paginate(layoutBlocks(summaryToBlocks(input)));

  const objects: string[] = [];
  const pageObjectIds: number[] = [];
  // 1 catalog, 2 pages tree, 3 font; page objects start at 4, in pairs.
  let nextId = 4;
  for (const _page of pages) {
    pageObjectIds.push(nextId);
    nextId += 2;
  }

  const kids = pageObjectIds.map((id) => `${id} 0 R`).join(' ');
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';

  pages.forEach((page, index) => {
    const pageId = pageObjectIds[index];
    const contentId = pageId + 1;
    const stream = contentStream(page);
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < nextId; id += 1) {
    offsets[id] = body.length;
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefStart = body.length;
  let xref = `xref\n0 ${nextId}\n0000000000 65535 f \n`;
  for (let id = 1; id < nextId; id += 1) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer =
    `trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  const pdf = body + xref + trailer;

  return Uint8Array.from(pdf, (char) => char.charCodeAt(0) & 0xff);
}

/** Adds a .pdf extension that mirrors the document name. */
export function pdfFileName(documentName: string): string {
  const base = documentName.replace(/\.[^./]+$/, '') || 'summary';
  return `${base}.pdf`;
}
