import type { Chunk, PageText } from '../types';

export interface ChunkOptions {
  /** Target maximum characters per chunk. Default 2400. */
  maxChars?: number;
  /** A chunk shorter than this absorbs the next page's blocks across the page boundary. Default 200. */
  minChars?: number;
}

const DEFAULT_MAX_CHARS = 2400;
const DEFAULT_MIN_CHARS = 200;

interface Block {
  readonly page: number;
  readonly text: string;
}

/**
 * Splits normalized page text into chunks, never losing which pages each
 * chunk came from. Blocks never straddle a page boundary; a chunk may span
 * pages only when its length is below minChars, and every chunk stays under
 * maxChars (oversized blocks are split at sentence boundaries).
 */
export function chunkPages(pages: readonly PageText[], options: ChunkOptions = {}): Chunk[] {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const minChars = options.minChars ?? DEFAULT_MIN_CHARS;

  const chunks: Chunk[] = [];
  let current: { blocks: string[]; pageStart: number; pageEnd: number; length: number } | null = null;

  const close = (): void => {
    if (!current) return;
    chunks.push({
      id: `chunk-${chunks.length + 1}`,
      pageStart: current.pageStart,
      pageEnd: current.pageEnd,
      text: current.blocks.join('\n\n'),
    });
    current = null;
  };

  for (const page of pages) {
    for (const block of blocksOf(page)) {
      const pieces = block.text.length > maxChars ? splitOversized(block.text, maxChars) : [block.text];
      for (const piece of pieces) {
        if (current && canAbsorb(current, page.pageNumber, piece.length, maxChars, minChars)) {
          current.blocks.push(piece);
          current.pageEnd = page.pageNumber;
          current.length += piece.length + 2;
        } else {
          close();
          current = { blocks: [piece], pageStart: page.pageNumber, pageEnd: page.pageNumber, length: piece.length };
        }
      }
    }
  }
  close();
  return chunks;
}

function canAbsorb(
  current: { length: number; pageEnd: number },
  page: number,
  pieceLength: number,
  maxChars: number,
  minChars: number,
): boolean {
  const fits = current.length + pieceLength + 2 <= maxChars;
  if (!fits) return false;
  const samePage = current.pageEnd === page;
  // Crossing a page boundary is only allowed when the chunk would
  // otherwise be too small to summarize on its own.
  return samePage || current.length < minChars;
}

function blocksOf(page: PageText): Block[] {
  return page.text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0)
    .map((text) => ({ page: page.pageNumber, text }));
}

function splitOversized(text: string, maxChars: number): string[] {
  const pieces: string[] = [];
  let rest = text.trim();
  while (rest.length > maxChars) {
    const at = cutIndex(rest, maxChars);
    pieces.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest.length > 0) pieces.push(rest);
  return pieces;
}

function cutIndex(text: string, maxChars: number): number {
  const sentence = text.lastIndexOf('. ', maxChars);
  if (sentence >= maxChars / 2) return sentence + 1;
  const space = text.lastIndexOf(' ', maxChars);
  return space > 0 ? space : maxChars;
}
