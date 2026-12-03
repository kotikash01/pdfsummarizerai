import { describe, expect, it, vi } from 'vitest';
import {
  BYOK_DISCLOSURE,
  BYOK_PROVIDERS,
  ByokProvider,
  ByokRequestError,
  debugWireRequest,
  labelFor,
} from './byokProvider';
import type { ChatRequest } from '../chat/chatProvider';
import type { Chunk } from '../types';

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => body } as unknown as Response;
}

function openaiResponse(content: string): Response {
  return jsonResponse({ choices: [{ message: { content } }] });
}

const chunks: Chunk[] = [{ id: 'c1', pageStart: 2, pageEnd: 3, text: 'Revenue doubled.' }];

const chatRequest: ChatRequest = {
  question: 'What happened to revenue?',
  chunks,
  history: [
    { role: 'user', text: 'Hi' },
    { role: 'assistant', text: 'Hello [pages 1–2].' },
  ],
};

describe('BYOK disclosure', () => {
  it('names what leaves the browser: selected text chunks and the key, to the chosen provider', () => {
    expect(BYOK_DISCLOSURE).toContain('text chunks');
    expect(BYOK_DISCLOSURE).toContain('API key');
    expect(BYOK_DISCLOSURE).toContain('provider you choose');
    expect(BYOK_DISCLOSURE.toLowerCase()).toContain('never sent to us');
  });

  it('labels every supported provider', () => {
    expect(BYOK_PROVIDERS.map((p) => p.id)).toEqual(['openai', 'anthropic', 'gemini']);
  });
});

describe('ByokProvider chat', () => {
  it('sends the question, document text, and history to the provider endpoint', async () => {
    const fetchImpl = vi.fn(async () => openaiResponse('It doubled [pages 2–3].'));
    const provider = new ByokProvider({ provider: 'openai', apiKey: 'sk-test' }, fetchImpl);

    const answer = await provider.answer(chatRequest);

    expect(answer).toBe('It doubled [pages 2–3].');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(init.headers).toBeDefined();
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(init.body as string) as { messages: { content: string }[] };
    expect(body.messages[0].content).toContain('What happened to revenue?');
    expect(body.messages[0].content).toContain('Revenue doubled.');
    expect(body.messages[0].content).toContain('[pages 2–3]');
    expect(body.messages[0].content).toContain('Q: Hi');
    expect(body.messages[0].content).toContain('A: Hello [pages 1–2].');
  });

  it('adapts the response shape for Anthropic and Gemini', async () => {
    const anthropic = new ByokProvider({ provider: 'anthropic', apiKey: 'k' }, async () =>
      jsonResponse({ content: [{ text: 'Anthropic says [pages 1–1].' }] }),
    );
    expect(await anthropic.answer(chatRequest)).toBe('Anthropic says [pages 1–1].');

    const gemini = new ByokProvider({ provider: 'gemini', apiKey: 'k' }, async () =>
      jsonResponse({ candidates: [{ content: { parts: [{ text: 'Gemini says [pages 1–2].' }] } }] }),
    );
    expect(await gemini.answer(chatRequest)).toBe('Gemini says [pages 1–2].');
  });

  it('maps network and HTTP failures to a non-empty ByokRequestError', async () => {
    const networkFailure = new ByokProvider({ provider: 'openai', apiKey: 'k' }, async () => {
      throw new TypeError('fetch failed');
    });
    await expect(networkFailure.answer(chatRequest)).rejects.toBeInstanceOf(ByokRequestError);

    const http401 = new ByokProvider({ provider: 'openai', apiKey: 'k' }, async () =>
      jsonResponse({ error: { message: 'Incorrect API key' } }, false, 401),
    );
    const error = await http401.answer(chatRequest).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ByokRequestError);
    expect((error as Error).message).toContain('401');
    expect((error as Error).message).toContain('Incorrect API key');

    const empty = new ByokProvider({ provider: 'openai', apiKey: 'k' }, async () =>
      openaiResponse('  '),
    );
    await expect(empty.answer(chatRequest)).rejects.toThrow(/empty response/);
  });

  it('runs hierarchical summarization and preserves page citations', async () => {
    const fetchImpl = vi.fn()
      .mockImplementationOnce(async () => openaiResponse('TITLE: Results\nRevenue doubled [pages 2–3].'))
      .mockImplementationOnce(async () =>
        openaiResponse('EXECUTIVE: Revenue doubled [pages 2–3].\nPOINTS:\n- Growth'),
      );

    const provider = new ByokProvider({ provider: 'openai', apiKey: 'k' }, fetchImpl as never);
    const summary = await provider.summarize({ chunks, length: 'brief', tone: 'neutral' });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(summary.executiveSummary).toContain('[pages 2–3]');
    expect(summary.sections[0].summary).toContain('[pages 2–3]');
    expect(summary.keyPoints).toEqual(['Growth']);
  });
});

describe('wire requests', () => {
  it('points each provider at its own endpoint and header scheme', () => {
    const openai = debugWireRequest({ provider: 'openai', apiKey: 'k1' }, 'p');
    expect(openai.url).toContain('api.openai.com');
    expect(openai.headers.Authorization).toBe('Bearer k1');

    const anthropic = debugWireRequest({ provider: 'anthropic', apiKey: 'k2' }, 'p');
    expect(anthropic.url).toContain('api.anthropic.com');
    expect(anthropic.headers['x-api-key']).toBe('k2');

    const gemini = debugWireRequest({ provider: 'gemini', apiKey: 'k3' }, 'p');
    expect(gemini.url).toContain('generativelanguage.googleapis.com');
    expect(gemini.url).toContain(encodeURIComponent('k3'));
  });

  it('labels providers for user-facing errors', () => {
    expect(labelFor('openai')).toBe('OpenAI');
    expect(labelFor('gemini')).toBe('Google Gemini');
  });
});
