/**
 * markdown.tsx — Lightweight markdown renderer for LLM output
 *
 * Design decision (for viva):
 * We deliberately avoid react-markdown (~190 kB gzipped) and instead write a
 * purpose-built parser that handles only the patterns LLMs actually produce.
 * This keeps the bundle lean and gives us full control over styling.
 *
 * Supported syntax:
 *   ``` lang ... ```  — fenced code blocks
 *   `code`            — inline code
 *   **bold**          — bold text
 *   *italic*          — italic text
 *   # / ## / ###      — headings
 *   - item / * item   — bullet lists
 *   1. item           — numbered lists
 *   ---               — horizontal rule
 *   (blank line)      — vertical spacing
 *
 * The parser is line-oriented: it walks the lines array with an index variable,
 * consuming multiple lines for code blocks and returning early. This is an
 * O(n) single-pass approach with no backtracking.
 */

import React from 'react';

// ─── Inline formatter ─────────────────────────────────────────────────────────

/**
 * renderInline
 * Splits a line into plain text and formatted spans using a single regex.
 * The alternation pattern captures inline code, bold, and italic in that order
 * of precedence (longest match first).
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  // Match inline code first (backtick), then bold (**), then italic (*)
  const INLINE_RE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = INLINE_RE.exec(text)) !== null) {
    // Push any plain text before this match
    if (m.index > lastIndex) {
      tokens.push(text.slice(lastIndex, m.index));
    }
    const raw = m[0];
    const key = `${keyPrefix}-${m.index}`;

    if (raw.startsWith('`')) {
      tokens.push(
        <code
          key={key}
          className="bg-zinc-700/70 px-1.5 py-0.5 rounded text-emerald-300 text-[0.85em] font-mono"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('**')) {
      tokens.push(
        <strong key={key} className="font-semibold text-white">
          {raw.slice(2, -2)}
        </strong>
      );
    } else {
      // *italic*
      tokens.push(
        <em key={key} className="italic text-zinc-200">
          {raw.slice(1, -1)}
        </em>
      );
    }
    lastIndex = m.index + raw.length;
  }

  // Push any remaining plain text after the last match
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

// ─── Block parser ─────────────────────────────────────────────────────────────

export function parseMarkdown(content: string): React.ReactNode {
  if (!content) return null;

  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // ── Fenced code block ────────────────────────────────────────────────────
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim() || 'code';
      const codeLines: string[] = [];
      i++;
      // Consume lines until closing fence or end of input (handles partial streaming)
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      elements.push(
        <div key={`code-${i}`} className="my-3 rounded-xl overflow-hidden border border-zinc-700/50 text-left">
          {/* Language badge header */}
          <div className="flex items-center px-4 py-1.5 bg-zinc-800 border-b border-zinc-700/50">
            <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">
              {lang}
            </span>
          </div>
          <pre className="bg-zinc-900/80 p-4 overflow-x-auto">
            <code className="text-emerald-300 text-[13px] font-mono leading-relaxed">
              {codeLines.join('\n')}
            </code>
          </pre>
        </div>
      );
      i++; // skip the closing ```
      continue;
    }

    // ── Headings ─────────────────────────────────────────────────────────────
    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={`h3-${i}`} className="text-sm font-semibold text-white mt-4 mb-1">
          {renderInline(line.slice(4), `h3-${i}`)}
        </h3>
      );
    } else if (line.startsWith('## ')) {
      elements.push(
        <h2 key={`h2-${i}`} className="text-base font-semibold text-white mt-4 mb-1">
          {renderInline(line.slice(3), `h2-${i}`)}
        </h2>
      );
    } else if (line.startsWith('# ')) {
      elements.push(
        <h1 key={`h1-${i}`} className="text-lg font-bold text-white mt-4 mb-2">
          {renderInline(line.slice(2), `h1-${i}`)}
        </h1>
      );
    }

    // ── Bullet list ──────────────────────────────────────────────────────────
    else if (/^[-*]\s/.test(line)) {
      elements.push(
        <div key={`li-${i}`} className="flex gap-2 my-0.5 ml-1">
          <span className="text-emerald-400 mt-px flex-shrink-0 select-none">•</span>
          <span className="flex-1">{renderInline(line.slice(2), `li-${i}`)}</span>
        </div>
      );
    }

    // ── Numbered list ────────────────────────────────────────────────────────
    else if (/^\d+\.\s/.test(line)) {
      const m = line.match(/^(\d+)\.\s(.*)/);
      if (m) {
        elements.push(
          <div key={`num-${i}`} className="flex gap-2 my-0.5 ml-1">
            <span className="text-emerald-400 min-w-[1.5rem] flex-shrink-0 select-none">
              {m[1]}.
            </span>
            <span className="flex-1">{renderInline(m[2], `num-${i}`)}</span>
          </div>
        );
      }
    }

    // ── Horizontal rule ──────────────────────────────────────────────────────
    else if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      elements.push(<hr key={`hr-${i}`} className="border-zinc-700 my-4" />);
    }

    // ── Blank line → spacing ─────────────────────────────────────────────────
    else if (line.trim() === '') {
      elements.push(<div key={`sp-${i}`} className="h-2" />);
    }

    // ── Regular paragraph ────────────────────────────────────────────────────
    else {
      elements.push(
        <p key={`p-${i}`} className="leading-relaxed my-0.5">
          {renderInline(line, `p-${i}`)}
        </p>
      );
    }

    i++;
  }

  return <div className="space-y-0">{elements}</div>;
}
