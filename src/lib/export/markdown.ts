import type { DocumentSummary } from '../providers/provider';

export interface MarkdownExportInput {
  readonly documentName: string;
  readonly summary: DocumentSummary;
  /** Optional notice, e.g. the OCR quality notice, printed under the title. */
  readonly notice?: string;
  /** Optional language label when the summary shown is a translation. */
  readonly language?: string;
}

/**
 * Serializes the summary view to Markdown. Pure and dependency-free so the
 * structure is fully testable; the same string backs both the .md download
 * and the copy-to-clipboard share.
 */
export function summaryToMarkdown(input: MarkdownExportInput): string {
  const title = input.documentName.replace(/\.pdf$/i, '') || 'Summary';
  const lines: string[] = [`# ${title}`];

  if (input.language) lines.push(`_Translated to ${input.language}_`);
  if (input.notice) lines.push(`> ${input.notice}`);

  lines.push('## Executive summary', '', input.summary.executiveSummary.trim(), '', '## Key points');

  if (input.summary.keyPoints.length === 0) {
    lines.push('_No key points were detected in this document._');
  } else {
    for (const point of input.summary.keyPoints) lines.push(`- ${point.trim()}`);
  }

  lines.push('', '## Sections');

  if (input.summary.sections.length === 0) {
    lines.push('_No sections were detected in this document._');
  } else {
    for (const section of input.summary.sections) {
      lines.push(
        '',
        `### ${section.title.trim()} [pages ${section.pageStart}–${section.pageEnd}]`,
        '',
        section.summary.trim(),
      );
    }
  }

  return `${lines.join('\n')}\n`;
}

/** Adds a Markdown file extension that mirrors the document name. */
export function markdownFileName(documentName: string): string {
  return `${documentName.replace(/\.pdf$/i, '') || 'summary'}.md`;
}
