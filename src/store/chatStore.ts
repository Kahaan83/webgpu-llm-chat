/**
 * chatStore.ts — Global Zustand store for the chat session
 *
 * Design decisions (for viva defence):
 *
 * WHY ZUSTAND over React Context?
 *   Context re-renders EVERY consumer whenever any value changes. During token
 *   streaming the store gets updated ~10–20 times per second. With Context, the
 *   entire component tree would re-render on each token. Zustand uses a fine-grained
 *   subscription model — only the component that reads `streamingContent` re-renders
 *   on each token; the message list (which reads `messages`) stays frozen until
 *   generation completes and `finalizeAssistantMessage` is called.
 *
 * WHY SEPARATE `streamingContent` FROM `messages`?
 *   Keeping the in-progress token buffer separate from the finalized message array
 *   means two different components can subscribe to two different slices:
 *   - <MessageList> subscribes to `messages` — no re-render during streaming
 *   - <StreamingBubble> subscribes to `streamingContent` — re-renders per token
 *   This is the "split state" pattern for high-frequency updates.
 *
 * WHY NO REDUX / REDUCER PATTERN?
 *   Zustand eliminates all boilerplate. There are no action types, no dispatch,
 *   no separate reducers file. The store is a single function — easy to understand,
 *   easy to test, and zero runtime overhead from the action-creator machinery.
 */

import { create } from 'zustand';
import type { ChatMessage } from '@/workers/workerTypes';
import { db, type Conversation } from '@/db/db';

// ─── Domain Types ─────────────────────────────────────────────────────────────

/** A single turn in the conversation (user or assistant) */
export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** Unix ms — shown in tooltip on hover */
  timestamp: number;
  metrics?: {
    ttft: number;
    tokensPerSec: number;
    tokenCount: number;
    device: string;
  };
}

/** Metadata about the currently-loaded model, shown in the sidebar */
export interface ModelInfo {
  modelId: string;
  device: string;
  dtype: string;
}

/**
 * System prompt injected at position 0 of every worker message list.
 * The model sees this on every turn, giving it its behavioral instructions.
 */
export const DEFAULT_SYSTEM_PROMPT =
  "You are a helpful, concise AI assistant running entirely in the user's browser via WebGPU. " +
  "No data leaves the device. Respond clearly and accurately. " +
  "When writing code, always use fenced code blocks with the language identifier.";

// ─── Store Shape ──────────────────────────────────────────────────────────────

interface ChatState {
  /** Completed conversation turns, in order */
  messages: Message[];
  /** True while the worker is emitting tokens for the current reply */
  isGenerating: boolean;
  /**
   * Accumulates tokens for the currently-streaming assistant reply.
   * Kept separate from `messages` so only the streaming bubble re-renders
   * during token delivery (see WHY above).
   */
  streamingContent: string;
  /** Set once model finishes loading; drives the sidebar badge */
  modelInfo: ModelInfo | null;

  // ── Phase 4 State (Database Persistence & Configuration Parameters) ────────
  /** Metadata of all conversation threads stored in IndexedDB */
  conversations: Conversation[];
  /** Primary key of the active conversation in IndexedDB (null if not yet saved) */
  currentConversationId: string | null;
  /** Behavioral guide override for the current conversation */
  systemPrompt: string;
  /** Controls output randomness (higher = creative, lower = focused) */
  temperature: number;
  /** Nucleus sampling probability (top percentage of tokens to sample from) */
  topP: number;
  /** Upper bound on sequence length for the assistant's reply */
  maxNewTokens: number;
  /** Repetition penalty (values > 1.0 penalize repetition) */
  repetitionPenalty: number;

  // ── Actions ──────────────────────────────────────────────────────────────────
  setModelInfo: (info: ModelInfo) => void;
  /** Add a user turn, updates Zustand synchronously, saves to Dexie asynchronously */
  addUserMessage: (text: string) => void;
  /** Reset streaming buffer just before a generation pass starts */
  startStreaming: () => void;
  /** Append one token chunk to the in-progress reply */
  appendToken: (token: string) => void;
  /** Move the completed streamed text into messages[], saves to Dexie asynchronously */
  finalizeAssistantMessage: (text: string, metrics?: Message['metrics']) => void;
  /** Push an error pseudo-message (not saved to IndexedDB to keep logs clean) */
  setError: (msg: string) => void;
  /** Clear conversation state in memory (prepares a clean slate for New Chat) */
  clearMessages: () => void;

  // ── Phase 4 IndexedDB Actions ────────────────────────────────────────────────
  /** Retrieves all historical conversations from IndexedDB */
  loadConversations: () => Promise<void>;
  /** Loads a conversation and its messages into memory */
  selectConversation: (id: string) => Promise<void>;
  /** Deletes a conversation and its associated messages from IndexedDB */
  deleteConversation: (id: string) => Promise<void>;
  /** Updates active parameters in Zustand and persists them to IndexedDB */
  updateSettings: (settings: {
    systemPrompt?: string;
    temperature?: number;
    topP?: number;
    maxNewTokens?: number;
    repetitionPenalty?: number;
  }) => Promise<void>;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useChatStore = create<ChatState>()((set) => ({
  messages: [],
  isGenerating: false,
  streamingContent: '',
  modelInfo: null,

  // Phase 4 initial state
  conversations: [],
  currentConversationId: null,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  temperature: 0.7,
  topP: 0.9,
  maxNewTokens: 512,
  repetitionPenalty: 1.1,

  setModelInfo: (info) => set({ modelInfo: info }),

  addUserMessage: (text) => {
    const state = useChatStore.getState();
    let convId = state.currentConversationId;
    const isNew = !convId;

    if (!convId) {
      convId = crypto.randomUUID();
    }

    const messageId = crypto.randomUUID();
    const newMsg: Message = {
      id: messageId,
      role: 'user',
      content: text.trim(),
      timestamp: Date.now(),
    };

    // 1. Synchronously update Zustand state so the UI and App.tsx's handleSend
    // read the updated messages immediately in the current microtask.
    set((s) => ({
      currentConversationId: convId,
      messages: [...s.messages, newMsg],
      isGenerating: true,
      streamingContent: '',
    }));

    // 2. Perform the asynchronous Dexie.js write operations in the background.
    (async () => {
      try {
        if (isNew) {
          const newConv: Conversation = {
            id: convId!,
            // Auto-generate title from the first prompt
            title: text.trim().slice(0, 30) + (text.trim().length > 30 ? '...' : ''),
            modelId: state.modelInfo?.modelId ?? 'unknown',
            systemPrompt: state.systemPrompt,
            temperature: state.temperature,
            topP: state.topP,
            maxNewTokens: state.maxNewTokens,
            repetitionPenalty: state.repetitionPenalty,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          await db.conversations.add(newConv);
        } else {
          await db.conversations.update(convId!, { updatedAt: Date.now() });
        }

        await db.messages.add({
          id: messageId,
          conversationId: convId!,
          role: 'user',
          content: text.trim(),
          timestamp: newMsg.timestamp,
        });

        // Refresh the sidebar conversation list from DB
        const allConvs = await db.conversations.orderBy('updatedAt').reverse().toArray();
        set({ conversations: allConvs });
      } catch (err) {
        console.error('[chatStore] Failed to save user message to IndexedDB:', err);
      }
    })();
  },

  startStreaming: () => set({ streamingContent: '' }),

  appendToken: (token) =>
    set((state) => ({ streamingContent: state.streamingContent + token })),

  finalizeAssistantMessage: (text, metrics) => {
    const state = useChatStore.getState();
    const convId = state.currentConversationId;
    if (!convId) return;

    const messageId = crypto.randomUUID();
    const newMsg: Message = {
      id: messageId,
      role: 'assistant',
      content: text,
      timestamp: Date.now(),
      metrics,
    };

    // 1. Update state synchronously
    set((s) => ({
      messages: [...s.messages, newMsg],
      isGenerating: false,
      streamingContent: '',
    }));

    // 2. Save assistant response to Dexie in the background
    (async () => {
      try {
        await db.messages.add({
          id: messageId,
          conversationId: convId,
          role: 'assistant',
          content: text,
          timestamp: newMsg.timestamp,
          metrics,
        });

        await db.conversations.update(convId, { updatedAt: Date.now() });

        const allConvs = await db.conversations.orderBy('updatedAt').reverse().toArray();
        set({ conversations: allConvs });
      } catch (err) {
        console.error('[chatStore] Failed to save assistant response to IndexedDB:', err);
      }
    })();
  },

  setError: (msg) =>
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `⚠️ ${msg}`,
          timestamp: Date.now(),
        },
      ],
      isGenerating: false,
      streamingContent: '',
    })),

  clearMessages: () =>
    set({
      messages: [],
      streamingContent: '',
      isGenerating: false,
      currentConversationId: null,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      temperature: 0.7,
      topP: 0.9,
      maxNewTokens: 512,
      repetitionPenalty: 1.1,
    }),

  loadConversations: async () => {
    try {
      const allConvs = await db.conversations.orderBy('updatedAt').reverse().toArray();
      set({ conversations: allConvs });
    } catch (err) {
      console.error('[chatStore] Failed to load conversations:', err);
    }
  },

  selectConversation: async (id) => {
    try {
      const conv = await db.conversations.get(id);
      if (!conv) return;

      const dbMsgs = await db.messages
        .where('conversationId')
        .equals(id)
        .sortBy('timestamp');

      const messages: Message[] = dbMsgs.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        metrics: m.metrics,
      }));

      set({
        currentConversationId: id,
        messages,
        systemPrompt: conv.systemPrompt ?? DEFAULT_SYSTEM_PROMPT,
        temperature: conv.temperature ?? 0.7,
        topP: conv.topP ?? 0.9,
        maxNewTokens: conv.maxNewTokens ?? 512,
        repetitionPenalty: conv.repetitionPenalty ?? 1.1,
        isGenerating: false,
        streamingContent: '',
      });
    } catch (err) {
      console.error('[chatStore] Failed to select conversation:', err);
    }
  },

  deleteConversation: async (id) => {
    try {
      await db.conversations.delete(id);
      await db.messages.where('conversationId').equals(id).delete();

      const state = useChatStore.getState();
      if (state.currentConversationId === id) {
        state.clearMessages();
      }
      
      const allConvs = await db.conversations.orderBy('updatedAt').reverse().toArray();
      set({ conversations: allConvs });
    } catch (err) {
      console.error('[chatStore] Failed to delete conversation:', err);
    }
  },

  updateSettings: async (settings) => {
    set((s) => ({
      systemPrompt: settings.systemPrompt !== undefined ? settings.systemPrompt : s.systemPrompt,
      temperature: settings.temperature !== undefined ? settings.temperature : s.temperature,
      topP: settings.topP !== undefined ? settings.topP : s.topP,
      maxNewTokens: settings.maxNewTokens !== undefined ? settings.maxNewTokens : s.maxNewTokens,
      repetitionPenalty: settings.repetitionPenalty !== undefined ? settings.repetitionPenalty : s.repetitionPenalty,
    }));

    const state = useChatStore.getState();
    const convId = state.currentConversationId;
    if (convId) {
      try {
        await db.conversations.update(convId, {
          systemPrompt: state.systemPrompt,
          temperature: state.temperature,
          topP: state.topP,
          maxNewTokens: state.maxNewTokens,
          repetitionPenalty: state.repetitionPenalty,
          updatedAt: Date.now(),
        });

        const allConvs = await db.conversations.orderBy('updatedAt').reverse().toArray();
        set({ conversations: allConvs });
      } catch (err) {
        console.error('[chatStore] Failed to update conversation parameters in DB:', err);
      }
    }
  },
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * buildWorkerMessages
 *
 * Converts our Message[] into the ChatMessage[] format the Web Worker expects.
 * Prepends the system prompt so the model always has its behavioral context.
 */
export function buildWorkerMessages(
  messages: Message[],
  systemPrompt = DEFAULT_SYSTEM_PROMPT
): ChatMessage[] {
  return [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    })),
  ];
}
