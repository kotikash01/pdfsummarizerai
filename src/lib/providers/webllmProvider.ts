import type { DocumentSummary, SummaryProgress, SummaryProvider, SummaryRequest } from './provider';
import type { ChatProvider, ChatRequest } from '../chat/chatProvider';
import { documentTextFor } from '../chat/chatProvider';
import { summarizeHierarchically } from './hierarchical';
import { chatPrompt } from '../prompts';
import { formatChatAnswer } from '../chat/format';

/**
 * Small instruct model that runs on consumer WebGPU hardware. The download is
 * cached by the WebLLM runtime after the first run.
 */
export const LOCAL_MODEL_ID = 'Llama-3.2-1B-Instruct-q4f32_1-MLC';

export class WebGpuUnavailableError extends Error {
  constructor() {
    super(
      'WebGPU is not available in this browser, so local AI mode cannot run. ' +
        'Use a recent Chrome, Edge, or other WebGPU-enabled browser, or switch to API key mode.',
    );
    this.name = 'WebGpuUnavailableError';
  }
}

/** True when this browser exposes WebGPU. Pure in the navigator it is given. */
export function isWebGpuAvailable(nav: { gpu?: unknown } = globalThis.navigator): boolean {
  return typeof nav?.gpu === 'object' && nav.gpu !== null;
}

/**
 * Minimal structural shape of the WebLLM engine we use. Declaring it here
 * keeps the WebLLM import dynamic and lazy: the library is only fetched
 * when a user actually picks local mode.
 */
interface WebLlmEngine {
  chat: {
    completions: {
      create(options: {
        messages: { role: 'user'; content: string }[];
        temperature?: number;
        stream?: false;
      }): Promise<{ choices: { message: { content: string } }[] }>;
    };
  };
}

type CreateEngine = (
  model: string,
  init?: { initProgressCallback?: (report: { text: string }) => void },
) => Promise<WebLlmEngine>;

async function loadEngine(onStatus?: (status: string) => void): Promise<WebLlmEngine> {
  if (!isWebGpuAvailable()) throw new WebGpuUnavailableError();
  const webllm = (await import('@mlc-ai/web-llm')) as { CreateMLCEngine: CreateEngine };
  return webllm.CreateMLCEngine(LOCAL_MODEL_ID, {
    initProgressCallback: (report) => onStatus?.(report.text),
  });
}

/**
 * Local, private provider: inference runs on the device's GPU via WebLLM and
 * makes zero network requests for document content once the model is cached.
 */
export class WebLlmProvider implements SummaryProvider, ChatProvider {
  readonly name = 'webllm:local';

  private enginePromise: Promise<WebLlmEngine>;

  constructor(onStatus?: (status: string) => void) {
    this.enginePromise = loadEngine(onStatus);
  }

  /** Resolves when the model is ready; surfaces the no-WebGPU error early. */
  async ready(): Promise<void> {
    await this.enginePromise;
  }

  async summarize(
    request: SummaryRequest,
    onProgress?: (progress: SummaryProgress) => void,
  ): Promise<DocumentSummary> {
    const engine = await this.enginePromise;
    return summarizeHierarchically(request, async (prompt) => {
      const completion = await engine.chat.completions.create({
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
      });
      return completion.choices[0]?.message?.content ?? '';
    }, onProgress);
  }

  async answer(request: ChatRequest): Promise<string> {
    const engine = await this.enginePromise;
    const completion = await engine.chat.completions.create({
      messages: [
        {
          role: 'user',
          content: chatPrompt({
            question: request.question,
            documentText: documentTextFor(request.chunks),
            history: request.history,
          }),
        },
      ],
      temperature: 0.2,
    });
    return formatChatAnswer(completion.choices[0]?.message?.content ?? '');
  }

  /** Free-form completion for the study generators and translation. */
  async generate(prompt: string): Promise<string> {
    const engine = await this.enginePromise;
    const completion = await engine.chat.completions.create({
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
    });
    return (completion.choices[0]?.message?.content ?? '').trim();
  }
}
