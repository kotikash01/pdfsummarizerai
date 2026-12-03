import type {
  DocumentSummary,
  SummaryProgress,
  SummaryProvider,
  SummaryRequest,
} from './provider';
import type { ChatProvider, ChatRequest } from '../chat/chatProvider';
import { documentTextFor } from '../chat/chatProvider';
import { summarizeHierarchically, type LlmCaller } from './hierarchical';
import { chatPrompt } from '../prompts';
import { formatChatAnswer } from '../chat/format';
import { toUserMessage } from '../errors';

export type ByokProviderName = 'openai' | 'anthropic' | 'gemini';

export interface ByokConfig {
  readonly provider: ByokProviderName;
  readonly apiKey: string;
}

/**
 * Exactly what leaves the browser in BYOK mode, shown to the user before the
 * first request. Referenced by the settings UI and asserted in its test.
 */
export const BYOK_DISCLOSURE =
  'In API key mode, the selected text chunks of your document and your API key are sent ' +
  'directly from your browser to the provider you choose (OpenAI, Anthropic, or Google Gemini). ' +
  'Your document is never sent to us — we run no servers — but the provider you choose will ' +
  'receive the text you ask it to summarize or answer questions about. Your key stays in ' +
  'memory in this tab only and is gone when you close it, unless you opt in to saving it.';

export const BYOK_PROVIDERS: readonly { readonly id: ByokProviderName; readonly label: string }[] = [
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'gemini', label: 'Google Gemini' },
];

export class ByokRequestError extends Error {
  constructor(message: string) {
    super(message || 'The AI request failed. Check your API key and try again.');
    this.name = 'ByokRequestError';
  }
}

interface CompletionResult {
  readonly text: string;
}

/** Per-provider endpoint, headers, and body/response adapters. */
interface ProviderAdapter {
  endpoint: string;
  headers: Record<string, string>;
  buildBody: (prompt: string) => unknown;
  parseResponse: (payload: unknown) => CompletionResult;
}

const ANTHROPIC_VERSION = '2023-06-01';

function adapters(key: string): Record<ByokProviderName, ProviderAdapter> {
  return {
    openai: {
      endpoint: 'https://api.openai.com/v1/chat/completions',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      buildBody: (prompt) => ({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
      }),
      parseResponse: (payload) => ({
        text: textAt(payload, ['choices', 0, 'message', 'content']),
      }),
    },
    anthropic: {
      endpoint: 'https://api.anthropic.com/v1/messages',
      headers: {
        'x-api-key': key,
        'anthropic-version': ANTHROPIC_VERSION,
        'Content-Type': 'application/json',
      },
      buildBody: (prompt) => ({
        model: 'claude-sonnet-4-5',
        max_tokens: 4096,
        messages: [{ role: 'user', content: prompt }],
      }),
      parseResponse: (payload) => ({
        text: textAt(payload, ['content', 0, 'text']),
      }),
    },
    gemini: {
      endpoint: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`,
      headers: { 'Content-Type': 'application/json' },
      buildBody: (prompt) => ({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2 },
      }),
      parseResponse: (payload) => ({
        text: textAt(payload, ['candidates', 0, 'content', 'parts', 0, 'text']),
      }),
    },
  };
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Bring-your-own-key provider for OpenAI, Anthropic, and Gemini. Implements
 * both summarization (hierarchical) and chat. The key lives only in this
 * instance; fetch is injectable so tests never touch the network.
 */
export class ByokProvider implements SummaryProvider, ChatProvider {
  readonly name: string;

  private readonly config: ByokConfig;
  private readonly fetchImpl: FetchLike;

  constructor(config: ByokConfig, fetchImpl: FetchLike = ((url, init) => fetch(url, init)) as FetchLike) {
    this.config = config;
    this.fetchImpl = fetchImpl;
    this.name = `byok:${config.provider}`;
  }

  async summarize(
    request: SummaryRequest,
    onProgress?: (progress: SummaryProgress) => void,
  ): Promise<DocumentSummary> {
    return summarizeHierarchically(request, this.caller(), onProgress);
  }

  async answer(request: ChatRequest): Promise<string> {
    const prompt = chatPrompt({
      question: request.question,
      documentText: documentTextFor(request.chunks),
      history: request.history,
    });
    const result = await this.complete(prompt);
    return formatChatAnswer(result.text);
  }

  /** Free-form completion for the study generators and translation. */
  async generate(prompt: string): Promise<string> {
    const result = await this.complete(prompt);
    return result.text.trim();
  }

  private caller(): LlmCaller {
    return async (prompt) => (await this.complete(prompt)).text;
  }

  private async complete(prompt: string): Promise<CompletionResult> {
    const adapter = adapters(this.config.apiKey)[this.config.provider];
    let response: Response;
    try {
      response = await this.fetchImpl(adapter.endpoint, {
        method: 'POST',
        headers: adapter.headers,
        body: JSON.stringify(adapter.buildBody(prompt)),
      });
    } catch (error: unknown) {
      throw new ByokRequestError(
        `Could not reach ${labelFor(this.config.provider)}: ${toUserMessage(error)}`,
      );
    }
    if (!response.ok) {
      const detail = await safeErrorDetail(response);
      throw new ByokRequestError(
        `${labelFor(this.config.provider)} returned ${response.status}${detail ? `: ${detail}` : '.'}`.trimEnd(),
      );
    }
    const payload: unknown = await response.json();
    const text = adapter.parseResponse(payload).text;
    if (!text || text.trim().length === 0) {
      throw new ByokRequestError(`${labelFor(this.config.provider)} returned an empty response.`);
    }
    return { text };
  }
}

/** Exposed for tests: the exact wire request a prompt would produce. */
export function debugWireRequest(config: ByokConfig, prompt: string): {
  url: string;
  headers: Record<string, string>;
  body: string;
} {
  const adapter = adapters(config.apiKey)[config.provider];
  return { url: adapter.endpoint, headers: adapter.headers, body: JSON.stringify(adapter.buildBody(prompt)) };
}

export function labelFor(provider: ByokProviderName): string {
  return BYOK_PROVIDERS.find((entry) => entry.id === provider)?.label ?? provider;
}

async function safeErrorDetail(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: { message?: unknown } };
    const message = payload.error?.message;
    return typeof message === 'string' ? message.slice(0, 200) : '';
  } catch {
    return '';
  }
}

function textAt(payload: unknown, path: readonly (string | number)[]): string {
  let current: unknown = payload;
  for (const key of path) {
    if (typeof current !== 'object' || current === null) return '';
    current = (current as Record<string | number, unknown>)[key];
  }
  return typeof current === 'string' ? current : '';
}
