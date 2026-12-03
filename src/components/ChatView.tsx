import { useState } from 'react';
import type { AiProvider } from '../lib/aiConfig';
import type { ChatTurn } from '../lib/chat/chatProvider';
import { answerSegments } from '../lib/chat/format';
import { toUserMessage } from '../lib/errors';
import type { Chunk } from '../lib/types';

interface ChatViewProps {
  readonly provider: AiProvider;
  readonly chunks: readonly Chunk[];
  readonly onSelectPage: (page: number) => void;
}

interface Message extends ChatTurn {
  readonly id: number;
  readonly error?: boolean;
}

let messageId = 0;

/**
 * Document Q&A tab. Every assistant answer is rendered through the citation
 * parser; a citation click hands the page to the reader panel for
 * highlighting. Empty model answers can never render as blank messages.
 */
export function ChatView({ provider, chunks, onSelectPage }: ChatViewProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);

  const ask = async (question: string): Promise<void> => {
    const userMessage: Message = { id: ++messageId, role: 'user', text: question };
    const history = messages.map(({ role, text }) => ({ role, text }));
    setMessages((current) => [...current, userMessage]);
    setDraft('');
    setPending(true);
    try {
      const answer = await provider.answer({ question, chunks, history });
      setMessages((current) => [...current, { id: ++messageId, role: 'assistant', text: answer }]);
    } catch (error: unknown) {
      setMessages((current) => [
        ...current,
        { id: ++messageId, role: 'assistant', text: toUserMessage(error), error: true },
      ]);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="chat" aria-label="Chat about this document">
      <div className="chat__log">
        {messages.length === 0 && (
          <p className="chat__empty">Ask a question about this document. Answers cite their pages.</p>
        )}
        {messages.map((message) => (
          <div key={message.id} className={`chat__message chat__message--${message.role}`}>
            {message.role === 'user' ? (
              <p>{message.text}</p>
            ) : (
              <p className={message.error ? 'chat__error' : undefined}>
                {answerSegments(message.text).map((segment, index) =>
                  segment.kind === 'text' ? (
                    <span key={index}>{segment.text}</span>
                  ) : (
                    <button
                      key={index}
                      type="button"
                      className="chat__citation"
                      title={`Show page ${segment.citation.pageStart}`}
                      onClick={() => onSelectPage(segment.citation.pageStart)}
                    >
                      {segment.label}
                    </button>
                  ),
                )}
              </p>
            )}
          </div>
        ))}
        {pending && (
          <div className="chat__message chat__message--assistant" role="status">
            <p>Thinking…</p>
          </div>
        )}
      </div>

      <form
        className="chat__composer"
        onSubmit={(event) => {
          event.preventDefault();
          const question = draft.trim();
          if (question.length > 0 && !pending) void ask(question);
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask about this document…"
          aria-label="Your question"
          disabled={pending}
        />
        <button type="submit" className="primary" disabled={pending || draft.trim().length === 0}>
          Ask
        </button>
      </form>
    </div>
  );
}
