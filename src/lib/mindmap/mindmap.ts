import type { DocumentSummary } from '../providers/provider';

/**
 * Mind-map data shape: a labeled tree the UI renders as an SVG. Pure so the
 * shape is testable and the component stays a dumb renderer.
 */
export interface MindMapNode {
  readonly label: string;
  readonly kind: 'root' | 'branch' | 'leaf';
  readonly children: readonly MindMapNode[];
  /** Page range of the source section, when the node came from one. */
  readonly pageStart?: number;
  readonly pageEnd?: number;
}

/** First sentence of a text, for concise leaf labels. */
function firstSentence(text: string): string {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  const match = /^.{0,90}?[.!?](\s|$)/.exec(trimmed);
  const sentence = match ? match[0].trim() : trimmed.slice(0, 90);
  return sentence.length > 0 ? sentence : trimmed;
}

/**
 * Builds the mind map from the summary: the document as root, one branch per
 * section, each carrying its first key idea as a leaf, plus a "Key points"
 * branch when the summary has key points.
 */
export function buildMindMap(summary: DocumentSummary, documentName: string): MindMapNode {
  const sectionBranches: MindMapNode[] = summary.sections.map((section) => ({
    label: section.title.trim() || 'Section',
    kind: 'branch',
    pageStart: section.pageStart,
    pageEnd: section.pageEnd,
    children: [
      {
        label: firstSentence(section.summary),
        kind: 'leaf',
        children: [],
        pageStart: section.pageStart,
        pageEnd: section.pageEnd,
      },
    ],
  }));

  const children: MindMapNode[] = [];
  if (summary.keyPoints.length > 0) {
    children.push({
      label: 'Key points',
      kind: 'branch',
      children: summary.keyPoints.slice(0, 5).map((point) => ({
        label: firstSentence(point),
        kind: 'leaf',
        children: [],
      })),
    });
  }
  children.push(...sectionBranches);

  return {
    label: documentName.replace(/\.pdf$/i, '') || 'Document',
    kind: 'root',
    children,
  };
}
