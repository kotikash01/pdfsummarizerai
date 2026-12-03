import type { SummaryProvider } from './providers/provider';
import type { ChatProvider } from './chat/chatProvider';
import type { TextGenerator } from './translation/translate';
import { ByokProvider, type ByokProviderName } from './providers/byokProvider';
import { WebLlmProvider } from './providers/webllmProvider';
import { StubSummaryProvider } from './providers/stubProvider';

/** First-run AI mode choice. Settings live in memory only — nothing persists. */
export type AiMode = 'local' | 'byok';

export type AiSettings = { readonly mode: 'local' } | { readonly mode: 'byok'; readonly provider: ByokProviderName; readonly apiKey: string };

/** Anything the app needs from the AI layer: summary, chat, and free-form generation. */
export type AiProvider = SummaryProvider & ChatProvider & { readonly generate: TextGenerator };

/**
 * Offline verification hook: `?stub` in the URL selects the deterministic,
 * zero-network stub provider so every UI feature is exercisable in a real
 * browser without a GPU or an API key. Makes no requests at all, so the
 * privacy model is unaffected.
 */
function isStubMode(): boolean {
  return typeof window !== 'undefined' && window.location.search.includes('stub');
}

export function createAiProvider(settings: AiSettings): AiProvider {
  if (isStubMode()) return new StubSummaryProvider();
  if (settings.mode === 'local') return new WebLlmProvider();
  return new ByokProvider({ provider: settings.provider, apiKey: settings.apiKey });
}
