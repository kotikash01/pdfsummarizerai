import type { PageText } from '../types';

/** A request sent from the main thread to the extraction worker. */
export type ExtractionRequest = {
  type: 'extract';
  file: File;
};

/** A response sent from the extraction worker back to the main thread. */
export type ExtractionResponse =
  | { type: 'progress'; page: number; total: number }
  | { type: 'done'; pages: PageText[] }
  | { type: 'error'; message: string };

/**
 * Narrows an untrusted worker message to the extraction protocol, or null.
 *
 * pdf.js emits its own handshake messages ({sourceName, targetName, action})
 * on the same channel when it runs its fake-worker path inside our dedicated
 * worker, so unknown message shapes are expected and must be ignored, not
 * treated as protocol errors.
 */
export function parseProtocolMessage(data: unknown): ExtractionResponse | null {
  if (typeof data !== 'object' || data === null || !('type' in data)) return null;
  const candidate = data as { type: unknown };
  if (candidate.type === 'progress') {
    return isMessage(data, ['page', 'total'])
      ? (candidate as { type: 'progress'; page: number; total: number })
      : null;
  }
  if (candidate.type === 'done') {
    return isMessage(data, ['pages']) ? (candidate as { type: 'done'; pages: PageText[] }) : null;
  }
  if (candidate.type === 'error') {
    return isMessage(data, ['message']) ? (candidate as { type: 'error'; message: string }) : null;
  }
  return null;
}

function isMessage(data: object, requiredKeys: string[]): boolean {
  return requiredKeys.every((key) => key in data);
}
