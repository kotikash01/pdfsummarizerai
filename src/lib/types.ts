/** Text of a single PDF page, normalized to reading order. */
export interface PageText {
  readonly pageNumber: number;
  readonly text: string;
}

/** One summarization unit, tagged with the pages it came from. */
export interface Chunk {
  readonly id: string;
  readonly pageStart: number;
  readonly pageEnd: number;
  readonly text: string;
}
