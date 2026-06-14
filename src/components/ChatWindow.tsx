import { useEffect, useRef } from 'react';
import { useChatStore } from '@/store/chatStore';
import { MessageBubble, StreamingBubble } from '@/components/MessageBubble';
import { InputBar } from '@/components/InputBar';

interface ChatWindowProps {
  /** Called when the user submits a new message */
  onSend: (text: string) => void;
  /** Stop ongoing text generation pass */
  onStop?: () => void;
}

/**
 * ChatWindow
 *
 * The main chat panel. Reads from Zustand and owns the scroll container.
 *
 * Architecture (for viva):
 * - `messages` selector re-renders only when a turn is finalized (new message added)
 * - `streamingContent` selector re-renders on every token — ONLY this component and
 *   StreamingBubble re-render during generation, NOT the whole tree
 * - `isGenerating` selector drives the InputBar disabled state
 *
 * Auto-scroll strategy:
 *   We scroll to a sentinel <div ref={bottomRef}> after every change to
 *   messages.length OR streamingContent. This keeps the view pinned to the
 *   latest output during streaming without layout-thrashing reads of scrollTop.
 */
export function ChatWindow({ onSend, onStop }: ChatWindowProps) {
  // Fine-grained subscriptions — each selector subscribes independently
  const messages = useChatStore((s) => s.messages);
  const isGenerating = useChatStore((s) => s.isGenerating);
  const streamingContent = useChatStore((s) => s.streamingContent);

  const bottomRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom whenever a new message arrives or a token is appended
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingContent]);

  return (
    <div className="flex flex-col h-full">
      {/* ── Scrollable message list ── */}
      <div className="flex-1 overflow-y-auto py-6 space-y-5">
        {/* Empty state */}
        {messages.length === 0 && !isGenerating && (
          <EmptyState onSend={onSend} />
        )}

        {/* Finalized message bubbles */}
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {/* Streaming / thinking bubble */}
        {isGenerating && (
          <StreamingBubble content={streamingContent} />
        )}

        {/* Invisible sentinel element — we scroll into view after every update */}
        <div ref={bottomRef} className="h-4" />
      </div>

      {/* ── Sticky input bar ── */}
      <InputBar onSend={onSend} disabled={isGenerating} onStop={onStop} />
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

interface EmptyStateProps {
  onSend: (text: string) => void;
}

/** Shown before the first message. Clickable suggestion chips to get started. */
function EmptyState({ onSend }: EmptyStateProps) {
  const SUGGESTIONS = [
    "Explain WebGPU in simple terms",
    "Write a Python quicksort with comments",
    "What's the difference between TCP and UDP?",
    "Summarise the history of neural networks",
  ] as const;

  return (
    <div className="flex flex-col items-center justify-center min-h-full gap-8 px-4 pb-4 select-none">
      {/* Sparkle icon + headline */}
      <div className="text-center space-y-3">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto">
          <svg
            className="w-8 h-8 text-emerald-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z"
            />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-white">How can I help?</h2>
        <p className="text-sm text-zinc-400 max-w-xs">
          Fully private — your conversation stays on your device.
        </p>
      </div>

      {/* Suggestion chips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            id={`suggestion-${suggestion.slice(0, 20).replace(/\s+/g, '-').toLowerCase()}`}
            onClick={() => onSend(suggestion)}
            className="text-left px-4 py-3 rounded-xl border border-zinc-700/60 bg-zinc-800/40 hover:bg-zinc-800 hover:border-zinc-600 transition-all duration-150 text-sm text-zinc-300 group"
          >
            <span className="line-clamp-2 group-hover:text-zinc-100 transition-colors">
              {suggestion}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
