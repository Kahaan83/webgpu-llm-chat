import { useState, useRef, useCallback } from 'react';
import { clsx } from 'clsx';

interface InputBarProps {
  /** Called with the trimmed message text when the user submits */
  onSend: (text: string) => void;
  /** Disabled while the worker is generating — prevents double-sends */
  disabled: boolean;
  /** Callback to stop generation mid-stream */
  onStop?: () => void;
}

/**
 * InputBar
 *
 * The message composition area at the bottom of the chat pane.
 *
 * Design features:
 * - Auto-growing textarea: grows up to ~6 lines then scrolls internally.
 *   This matches the UX pattern used by ChatGPT and Claude.
 * - Enter to send, Shift+Enter for a literal newline (standard chat convention).
 * - Send button shows a spinner while disabled (generation in progress).
 * - Focus ring on the wrapper div (not the textarea) gives a contained glow effect.
 *
 * Auto-grow technique:
 *   Set height = 'auto' first to collapse, then set height = scrollHeight.
 *   This is necessary because textareas don't shrink unless you force a layout pass.
 *   Capped at MAX_HEIGHT px to prevent the input from consuming the whole screen.
 */
const MAX_TEXTAREA_HEIGHT = 160; // ~6 lines at 1.5rem line-height

export function InputBar({ onSend, disabled, onStop }: InputBarProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /** Recalculate and apply the textarea's natural content height */
  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT) + 'px';
  }, []);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setValue(e.target.value);
    adjustHeight();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Enter alone → send. Shift+Enter → newline (default textarea behaviour).
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  }

  function submitMessage() {
    const text = value.trim();
    if (!text || disabled) return;
    onSend(text);
    setValue('');
    // Reset textarea height after clearing
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }

  const canSend = value.trim().length > 0 && !disabled;
  const showStop = disabled && onStop;
  const isButtonDisabled = !showStop && !canSend;

  function handleButtonClick() {
    if (showStop) {
      onStop?.();
    } else {
      submitMessage();
    }
  }

  return (
    <div className="border-t border-zinc-800/80 bg-zinc-950 px-4 py-4 md:px-8">
      {/* Input row */}
      <div className="flex items-end gap-3 max-w-3xl mx-auto">
        {/* Textarea wrapper — provides the glowing focus ring */}
        <div
          className={clsx(
            'flex-1 bg-zinc-900 border rounded-2xl overflow-hidden transition-all duration-150',
            'focus-within:border-emerald-500/50 focus-within:ring-1 focus-within:ring-emerald-500/20',
            disabled && !onStop ? 'border-zinc-800 opacity-60' : 'border-zinc-700'
          )}
        >
          <textarea
            id="chat-input"
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            disabled={disabled && !onStop}
            placeholder={disabled ? 'AI is responding…' : 'Message the AI…'}
            rows={1}
            className={clsx(
              'w-full bg-transparent px-4 py-3 text-sm text-zinc-100',
              'placeholder-zinc-500 resize-none outline-none',
              'disabled:cursor-not-allowed'
            )}
            style={{ minHeight: '44px', maxHeight: `${MAX_TEXTAREA_HEIGHT}px` }}
          />
        </div>

        {/* Send / Stop button */}
        <button
          id="send-message-btn"
          onClick={handleButtonClick}
          disabled={isButtonDisabled}
          aria-label={showStop ? "Stop generating" : "Send message"}
          className={clsx(
            'flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center',
            'transition-all duration-150 active:scale-95',
            'focus-visible:outline-none focus-visible:ring-2',
            showStop
              ? 'bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-950/40 focus-visible:ring-rose-500'
              : canSend
              ? 'bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-900/30 focus-visible:ring-emerald-500'
              : 'bg-zinc-800 cursor-not-allowed'
          )}
        >
          {showStop ? (
            /* Stop Square icon */
            <svg
              className="w-4 h-4 text-white fill-current"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="4" y="4" width="16" height="16" rx="2" />
            </svg>
          ) : disabled ? (
            /* Spinner while generating but can't stop */
            <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
          ) : (
            /* Up-arrow icon */
            <svg
              className={clsx('w-4 h-4', canSend ? 'text-white' : 'text-zinc-600')}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          )}
        </button>
      </div>

      {/* Keyboard hint */}
      <p className="text-center text-[10px] text-zinc-600 mt-2 select-none">
        Enter to send · Shift+Enter for newline
      </p>
    </div>
  );
}
