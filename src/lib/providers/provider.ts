import type { Chunk } from '../types';

export type SummaryLength = 'brief' | 'balanced' | 'detailed';
export type SummaryTone = 'neutral' | 'executive' | 'simple';

export interface SectionSummary {
  readonly title: string;
  readonly pageStart: number;
  readonly pageEnd: number;
  readonly summary: string;
}

export interface DocumentSummary {
  readonly executiveSummary: string;
  readonly keyPoints: readonly string[];
  readonly sections: readonly SectionSummary[];
}

export interface SummaryRequest {
  readonly chunks: readonly Chunk[];
  readonly length: SummaryLength;
  readonly tone: SummaryTone;
}

export interface SummaryProgress {
  readonly phase: 'chunk' | 'combine';
  readonly completed: number;
  readonly total: number;
}

/**
 * Anything that can turn chunks into a document summary: the deterministic
 * stub today, WebLLM (local) or BYOK providers in later releases.
 */
export interface SummaryProvider {
  readonly name: string;
  summarize(request: SummaryRequest, onProgress?: (progress: SummaryProgress) => void): Promise<DocumentSummary>;
}
