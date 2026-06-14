import { useState } from 'react';
import { useChatStore } from '@/store/chatStore';
import { Sidebar } from '@/components/Sidebar';
import { ChatWindow } from '@/components/ChatWindow';

interface ChatLayoutProps {
  /** Passed down to ChatWindow → InputBar; executed in App.tsx where generate lives */
  onSend: (text: string) => void;
  /** Stop ongoing text generation pass */
  onStop?: () => void;
  /** Callback to trigger model hot-swapping loader view */
  onSwitchModel: () => void;
}

/**
 * ChatLayout
 *
 * Top-level shell for the chat experience. Responsible for:
 * - The two-column layout (sidebar + main chat panel)
 * - Mobile hamburger menu toggling the sidebar
 * - The top header bar (visible on all sizes)
 *
 * Layout strategy:
 *   flex-row on all breakpoints, but sidebar is position:fixed on mobile and
 *   position:relative on desktop (≥ md). The main panel always fills the remaining
 *   width via flex-1. The sidebar overlays on mobile (doesn't push content).
 */
export function ChatLayout({ onSend, onStop, onSwitchModel }: ChatLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const modelInfo = useChatStore((s) => s.modelInfo);

  return (
    <div className="flex h-screen bg-zinc-950 overflow-hidden">
      {/* ── Sidebar (always rendered; CSS controls visibility) ── */}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} onSwitchModel={onSwitchModel} />

      {/* ── Main panel ── */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top header bar */}
        <header className="flex items-center gap-3 px-4 md:px-6 py-3 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-sm flex-shrink-0">
          {/* Hamburger — mobile only */}
          <button
            id="open-sidebar-btn"
            onClick={() => setSidebarOpen(true)}
            className="md:hidden p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
            aria-label="Open sidebar"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" />
            </svg>
          </button>

          {/* Centre title on mobile, left-aligned on desktop */}
          <div className="flex-1 flex items-center gap-2">
            <h1 className="text-sm font-semibold text-zinc-200 truncate">
              {modelInfo
                ? modelInfo.modelId.split('/').pop()
                : 'Private AI Chat'}
            </h1>
            {modelInfo && (
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex-shrink-0">
                {modelInfo.device.toUpperCase()}
              </span>
            )}
          </div>

          {/* Right side privacy indicator */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] text-zinc-500 hidden sm:inline">On-device</span>
          </div>
        </header>

        {/* ── Chat window fills remaining space ── */}
        <div className="flex-1 min-h-0">
          <ChatWindow onSend={onSend} onStop={onStop} />
        </div>
      </div>
    </div>
  );
}
