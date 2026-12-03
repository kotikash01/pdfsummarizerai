/**
 * Citations appear inside AI output as "[pages 3–4]" (en dash or hyphen,
 * singular "page" also accepted). Parsing is pure so providers, the summary
 * view, and chat all share one source of truth for citation shapes.
 */

export interface Citation {
  readonly pageStart: number;
  readonly pageEnd: number;
}

export type AnswerSegment =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'citation'; readonly citation: Citation; readonly label: string };

const CITATION_PATTERN = /\[(?:pages? )(\d+)(?:\s*[–-]\s*(\d+))?\]/g;

/**
 * Splits text into plain-text and citation segments in order, so the UI can
 * render citation chips inline without regexes in components.
 */
export function parseAnswerSegments(text: string): AnswerSegment[] {
  const segments: AnswerSegment[] = [];
  let cursor = 0;
  for (const match of matchAll(text, CITATION_PATTERN)) {
    const citation = citationFromMatch(match);
    if (!citation) continue;
    if (match.index > cursor) {
      segments.push({ kind: 'text', text: text.slice(cursor, match.index) });
    }
    segments.push({ kind: 'citation', citation, label: match[0] });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) segments.push({ kind: 'text', text: text.slice(cursor) });
  return segments;
}

/** Every distinct citation in the text, in order of first appearance. */
export function extractCitations(text: string): Citation[] {
  const seen = new Set<string>();
  const citations: Citation[] = [];
  for (const segment of parseAnswerSegments(text)) {
    if (segment.kind !== 'citation') continue;
    const key = `${segment.citation.pageStart}-${segment.citation.pageEnd}`;
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push(segment.citation);
  }
  return citations;
}

function citationFromMatch(match: RegExpExecArray): Citation | null {
  const start = Number(match[1]);
  const end = match[2] === undefined ? start : Number(match[2]);
  if (!Number.isInteger(start) || start < 1) return null;
  if (!Number.isInteger(end) || end < start) return null;
  return { pageStart: start, pageEnd: end };
}

function matchAll(text: string, pattern: RegExp): RegExpExecArray[] {
  const regex = new RegExp(pattern.source, pattern.flags);
  const matches: RegExpExecArray[] = [];
  let match = regex.exec(text);
  while (match !== null) {
    matches.push(match);
    match = regex.exec(text);
  }
  return matches;
}
