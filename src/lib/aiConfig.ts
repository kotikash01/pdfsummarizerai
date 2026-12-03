import type { SummaryProvider } from './providers/provider';
import type { ChatProvider } from './chat/chatProvider';
import { ByokProvider, type ByokProviderName } from './providers/byokProvider';
import { WebLlmProvider } from './providers/webllmProvider';

/** First-run AI mode choice. Settings live in memory only — nothing persists. */
export type AiMode = 'local' | 'byok';

export type AiSettings = { readonly mode: 'local' } | { readonly mode: 'byok'; readonly provider: ByokProviderName; readonly apiKey: string };

/** Anything the app needs from the AI layer: summary and chat together. */
export type AiProvider = SummaryProvider & ChatProvider;

export function createAiProvider(settings: AiSettings): AiProvider {
  if (settings.mode === 'local') return new WebLlmProvider();
  return new ByokProvider({ provider: settings.provider, apiKey: settings.apiKey });
}
