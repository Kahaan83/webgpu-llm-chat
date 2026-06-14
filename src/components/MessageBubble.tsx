import { useState } from 'react';
import { clsx } from 'clsx';
import { parseMarkdown } from '@/lib/markdown';
import type { Message } from '@/store/chatStore';

// ─── Completed message bubble ─────────────────────────────────────────────────

interface MessageBubbleProps {
  message: Message;
}

/**
 * MessageBubble
 *
 * Renders a single finalized conversation turn.
 *
 * Layout:
 *  - User turns: right-aligned, emerald pill background
 *  - Assistant turns: left-aligned with avatar, dark card, hover-reveal copy button
 *
 * The copy-to-clipboard button uses the Clipboard API (available in all modern
 * browsers over HTTPS and localhost). The button is opacity-0 by default and
 * becomes visible on parent hover, keeping the UI clean.
 */
export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  // ── User bubble ─────────────────────────────────────────────────────────────
  if (isUser) {
    return (
      <div className="flex justify-end px-4 md:px-8">
        <div className="max-w-[80%] md:max-w-[70%]">
          <div className="bg-emerald-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words">
            {message.content}
          </div>
        </div>
      </div>
    );
  }

  // ── Assistant bubble ─────────────────────────────────────────────────────────
  return (
    <div className="flex gap-3 px-4 md:px-8 group">
      {/* Avatar mark */}
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mt-0.5">
        <span className="text-[10px] font-bold text-emerald-400 tracking-tight">AI</span>
      </div>

      {/* Message card + action row */}
      <div className="flex-1 min-w-0">
        <div className="bg-zinc-800/50 border border-zinc-700/30 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-zinc-100 break-words">
          {parseMarkdown(message.content)}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {/* Hover-revealed copy button */}
          <button
            id={`copy-msg-${message.id}`}
            onClick={handleCopy}
            className={clsx(
              'px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all duration-150',
              'opacity-0 group-hover:opacity-100 focus:opacity-100',
              copied
                ? 'text-emerald-400 bg-emerald-500/10'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800'
            )}
          >
            {copied ? '✓ Copied' : 'Copy'}
          </button>

          {/* Performance metrics badge */}
          {message.metrics && (
            <div className="text-[10px] text-zinc-500 font-mono flex items-center flex-wrap gap-1.5 select-none pr-1">
              <span className="text-emerald-400/80 font-bold bg-emerald-500/5 px-1.5 py-0.5 rounded border border-emerald-500/10">
                {message.metrics.device?.toUpperCase()}
              </span>
              <span>•</span>
              <span>{message.metrics.tokensPerSec} tok/s</span>
              <span>•</span>
              <span>TTFT: {message.metrics.ttft}ms</span>
              <span>•</span>
              <span>{message.metrics.tokenCount} tokens</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Streaming / in-progress bubble ──────────────────────────────────────────

interface StreamingBubbleProps {
  /** Accumulated token text so far (empty string = still "thinking") */
  content: string;
}

/**
 * StreamingBubble
 *
 * Shown while the worker is emitting tokens. Two sub-states:
 *  1. content === '' → "thinking" indicator (three bouncing dots)
 *     This covers the gap between the user sending and the first token arriving.
 *  2. content !== '' → partial markdown + blinking cursor
 *
 * The blinking cursor uses a CSS keyframe animation defined in index.css.
 * It signals to the user that output is still being generated.
 */
export function StreamingBubble({ content }: StreamingBubbleProps) {
  const isThinking = content === '';

  return (
    <div className="flex gap-3 px-4 md:px-8">
      {/* Same avatar as MessageBubble for visual consistency */}
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mt-0.5">
        <span className="text-[10px] font-bold text-emerald-400 tracking-tight">AI</span>
      </div>

      <div className="flex-1 min-w-0">
        <div className="bg-zinc-800/50 border border-zinc-700/30 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-zinc-100 break-words">
          {isThinking ? (
            /* Thinking dots — animationDelay staggers the bounce for a wave effect */
            <div className="flex gap-1.5 items-center h-5">
              {[0, 150, 300].map((delay) => (
                <div
                  key={delay}
                  className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
          ) : (
            <div className="relative">
              {/* Render the partial markdown as it accumulates */}
              {parseMarkdown(content)}
              {/* Blinking cursor appended after the last character */}
              <span
                className="inline-block w-[2px] h-[1em] bg-emerald-400 ml-0.5 align-middle"
                style={{ animation: 'cursor-blink 1s step-end infinite' }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
