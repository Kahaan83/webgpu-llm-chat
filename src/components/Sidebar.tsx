import { useState } from 'react';
import { clsx } from 'clsx';
import { useChatStore } from '@/store/chatStore';
import { SettingsPanel } from '@/components/SettingsPanel';

interface SidebarProps {
  /** Whether the sidebar is visible (controlled by parent on mobile) */
  isOpen: boolean;
  onClose: () => void;
  /** Callback to return to model selector loader screen */
  onSwitchModel: () => void;
}

/**
 * Sidebar
 *
 * Left panel showing model metadata, historic conversations list, settings control, and privacy badge.
 *
 * Design updates for Phase 4 (for viva):
 * - Displays saved conversation threads from IndexedDB dynamically.
 * - Selecting a thread switches active messages and parameter values.
 * - Contextual delete buttons appear on hover with safe confirm check.
 * - Integrates SettingsPanel gear button at the footer to trigger sampling configs.
 */
export function Sidebar({ isOpen, onClose, onSwitchModel }: SidebarProps) {
  const modelInfo = useChatStore((s) => s.modelInfo);
  const messages = useChatStore((s) => s.messages);
  const clearMessages = useChatStore((s) => s.clearMessages);

  // Phase 4 states and actions
  const conversations = useChatStore((s) => s.conversations);
  const currentConversationId = useChatStore((s) => s.currentConversationId);
  const selectConversation = useChatStore((s) => s.selectConversation);
  const deleteConversation = useChatStore((s) => s.deleteConversation);

  const [settingsOpen, setSettingsOpen] = useState(false);

  // Friendly short model name
  const shortModelName = modelInfo?.modelId.split('/').pop() ?? 'Unknown model';

  function handleNewChat() {
    clearMessages();
    onClose(); // close sidebar on mobile after action
  }

  return (
    <>
      {/* ── Mobile backdrop ── */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* ── Sidebar panel ── */}
      <aside
        className={clsx(
          // Layout
          'fixed md:relative inset-y-0 left-0 z-30 w-64 flex-shrink-0',
          'flex flex-col h-full',
          // Appearance
          'bg-zinc-900 border-r border-zinc-800',
          // Mobile animation
          'transition-transform duration-200 ease-in-out md:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* ── Header ── */}
        <div className="flex items-center justify-between px-4 pt-5 pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            {/* Shield icon */}
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center flex-shrink-0">
              <svg
                className="w-4 h-4 text-emerald-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
                />
              </svg>
            </div>
            <span className="font-bold text-white text-sm tracking-tight">Private AI</span>
          </div>

          {/* Close button — mobile only */}
          <button
            onClick={onClose}
            className="md:hidden p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
            aria-label="Close sidebar"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* ── New Chat button ── */}
        <div className="px-3 pt-3 flex-shrink-0">
          <button
            id="new-chat-btn"
            onClick={handleNewChat}
            className={clsx(
              'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium',
              'text-zinc-300 hover:text-white hover:bg-zinc-800 transition-all duration-150',
              'border border-zinc-700/50 hover:border-zinc-600'
            )}
          >
            <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            New Chat
          </button>
        </div>

        {/* ── Historic Conversations ── */}
        <div className="flex-1 overflow-y-auto px-2 mt-4 space-y-1 scrollbar-thin">
          <p className="px-3 mb-1.5 text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">
            Recent Chats
          </p>
          {conversations.length === 0 ? (
            <p className="px-3 py-2 text-xs text-zinc-600 italic">No saved chats</p>
          ) : (
            conversations.map((c) => {
              const isActive = c.id === currentConversationId;
              return (
                <div
                  key={c.id}
                  className={clsx(
                    'group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium cursor-pointer transition-all duration-150',
                    isActive
                      ? 'bg-zinc-800 text-zinc-100 border border-zinc-700/50 shadow-inner'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40 border border-transparent'
                  )}
                  onClick={() => {
                    selectConversation(c.id);
                    onClose(); // Close sidebar on mobile
                  }}
                >
                  <div className="truncate flex-1 pr-1 flex flex-col gap-0.5">
                    <span className="truncate">{c.title || 'Untitled chat'}</span>
                    <span className="text-[9px] text-zinc-500 font-mono truncate leading-none">
                      {c.modelId.split('/').pop()}
                    </span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm("Are you sure you want to delete this conversation?")) {
                        deleteConversation(c.id);
                      }
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-zinc-700 hover:text-red-400 transition-all text-zinc-500 focus-visible:opacity-100"
                    aria-label="Delete chat"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                    </svg>
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* ── Turn counter ── */}
        {messages.length > 0 && (
          <div className="px-4 py-2 border-t border-zinc-800/60 bg-zinc-900/30 flex-shrink-0">
            <p className="text-[10px] text-zinc-500 leading-none">
              {Math.ceil(messages.length / 2)} turn{messages.length > 2 ? 's' : ''} this session
            </p>
          </div>
        )}

        {/* ── Settings Trigger ── */}
        <div className="px-3 pb-1 pt-2 border-t border-zinc-800/80 flex-shrink-0">
          <button
            id="open-settings-btn"
            onClick={() => setSettingsOpen(true)}
            className={clsx(
              'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium',
              'text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all duration-150',
              'border border-transparent hover:border-zinc-700/50'
            )}
          >
            <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.43l-1.003.828c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.99l1.005.831a1.125 1.125 0 0 1 .26 1.43l-1.297 2.247a1.125 1.125 0 0 1-1.37.491l-1.216-.456c-.356-.133-.751-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.43l1.004-.83c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </svg>
            Generation Parameters
          </button>
        </div>

        {/* ── Model info card ── */}
        <div className="px-3 pb-2 flex-shrink-0">
          <div className="rounded-xl bg-zinc-800/50 border border-zinc-700/40 p-3 space-y-1.5">
            <div className="flex justify-between items-center">
              <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest leading-none">
                Active Model
              </p>
              <button
                onClick={onSwitchModel}
                className="text-[9px] font-semibold text-emerald-400 hover:text-emerald-300 hover:underline transition-all leading-none"
              >
                Change
              </button>
            </div>
            <p className="text-xs text-zinc-200 font-medium leading-tight break-all">
              {shortModelName}
            </p>
            {modelInfo && (
              <div className="flex flex-wrap gap-1">
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {modelInfo.device.toUpperCase()}
                </span>
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-zinc-700/60 text-zinc-400 border border-zinc-600/30">
                  {modelInfo.dtype}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* ── Privacy badge ── */}
        <div className="px-3 pb-4 flex-shrink-0">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/5 border border-emerald-500/15">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
            <span className="text-[10px] text-emerald-400/80 leading-none">
              On-device · Zero data sent
            </span>
          </div>
        </div>
      </aside>

      {/* ── Settings slide-over drawer ── */}
      <SettingsPanel isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
