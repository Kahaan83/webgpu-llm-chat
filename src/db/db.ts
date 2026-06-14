/**
 * db.ts — Dexie.js IndexedDB configuration
 *
 * Design decisions (for viva defence):
 *
 * WHY INDEXEDDB & DEXIE over LocalStorage?
 *   LocalStorage is synchronous, blocking the main UI thread during read/write
 *   operations. It is also limited to ~5MB, which would quickly exhaust if storing
 *   many conversations. IndexedDB is asynchronous, non-blocking, and has virtually
 *   unlimited storage (up to 50%+ of free disk space in modern browsers).
 *   Dexie.js provides a clean, promise-based, TypeScript-friendly wrapper around the
 *   notoriously complex native IndexedDB API.
 *
 * SCHEMA DESIGN:
 *   We store metadata in a `conversations` table and message histories in a separate
 *   `messages` table linked by `conversationId`. Indexes are set on fields we query
 *   by (e.g., `updatedAt` for ordering, `conversationId` for matching).
 */

import Dexie, { type Table } from 'dexie';

export interface Conversation {
  id: string;
  title: string;
  modelId: string;
  systemPrompt?: string;
  temperature?: number;
  topP?: number;
  maxNewTokens?: number;
  repetitionPenalty?: number;
  createdAt: number;
  updatedAt: number;
}

export interface DBMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  metrics?: {
    ttft: number;
    tokensPerSec: number;
    tokenCount: number;
    device: string;
  };
}

class PrivateAIChatDB extends Dexie {
  conversations!: Table<Conversation>;
  messages!: Table<DBMessage>;

  constructor() {
    super('PrivateAIChatDB');
    this.version(1).stores({
      conversations: 'id, title, modelId, createdAt, updatedAt',
      messages: 'id, conversationId, role, timestamp',
    });
  }
}

export const db = new PrivateAIChatDB();
