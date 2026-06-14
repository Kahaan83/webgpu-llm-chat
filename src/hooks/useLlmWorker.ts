import { useEffect, useRef, useCallback } from "react";
import type {
  WorkerOutboundMessage,
  WorkerProgressEvent,
  WorkerStatusEvent,
  WorkerGenerationEvent,
  ChatMessage,
} from "@/workers/workerTypes";

// ─── Callback interface for the hook consumer ─────────────────────────────────
// Using callbacks (rather than returned state) keeps this hook "headless" —
// it has no opinion on state shape, so it composes cleanly with Zustand in Phase 3.

export interface UseLlmWorkerCallbacks {
  /** Called for every progress chunk during model weight download */
  onProgress?: (data: WorkerProgressEvent["data"]) => void;
  /** Called whenever the worker's load-state changes (loading / ready / error) */
  onStatus?: (data: WorkerStatusEvent["data"]) => void;
  /** Called for every streaming token during generation */
  onToken?: (token: string) => void;
  /** Called once after generation finishes, with the full assembled text and performance statistics */
  onDone?: (
    text: string,
    metrics?: { ttft: number; tokensPerSec: number; tokenCount: number; device: string }
  ) => void;
  /** Called if generation (or loading) errors out */
  onError?: (error: string) => void;
}

export interface UseLlmWorkerReturn {
  /** Instruct the worker to download + compile the given model */
  loadModel: (modelId: string, device?: "webgpu" | "wasm" | "auto", dtype?: string) => void;
  /** Kick off a generation pass with the current conversation history */
  generate: (
    messages: ChatMessage[],
    opts?: { max_new_tokens?: number; temperature?: number; top_p?: number; repetition_penalty?: number }
  ) => void;
  /** Terminate the active worker (canceling downloads/inference) and spin up a fresh one */
  cancel: () => void;
  /** Gracefully stop generation on the worker without destroying the instance */
  stopGenerating: () => void;
  /** Whether a worker instance currently exists and is loaded with a model */
  isReady: boolean;
}

/**
 * useLlmWorker
 *
 * Spawns a single dedicated Web Worker backed by worker.ts and exposes a
 * typed, callback-driven API for loading models and streaming generations.
 *
 * Design decisions for viva:
 * - Worker is created lazily/dynamically and persisted via useRef to avoid
 *   re-spawning on every React render cycle.
 * - Callbacks are stored in a ref (callbacksRef) so the message handler
 *   always reads the latest props without needing to re-register the listener.
 *   This is the "stable reference" pattern — avoids stale closure bugs.
 * - The hook returns imperative methods (loadModel / generate / cancel) rather than
 *   reactive state, following the "headless hook" pattern that pairs well
 *   with an external store (Zustand).
 * - Cancellation Strategy: Since Transformers.js doesn't expose an AbortSignal
 *   for downloads, cancellation is achieved by terminating the worker thread
 *   (worker.terminate()) and spawning a new one. This cleanly reclaims GPU/CPU memory.
 */
export function useLlmWorker(callbacks: UseLlmWorkerCallbacks): UseLlmWorkerReturn {
  // Stable ref to the worker instance — survives re-renders
  const workerRef = useRef<Worker | null>(null);
  // Stable ref to latest callbacks — prevents stale-closure issues in the event handler
  const callbacksRef = useRef<UseLlmWorkerCallbacks>(callbacks);
  const isReadyRef = useRef(false);

  // Keep callbacksRef in sync with latest prop values every render
  useEffect(() => {
    callbacksRef.current = callbacks;
  });

  // Helper function to spawn and initialize the Web Worker
  const setupWorker = useCallback(() => {
    // Vite's ?worker URL import compiles worker.ts into its own JS bundle and
    // returns a constructor — this is the idiomatic Vite pattern for workers.
    // The explicit `{ type: "module" }` option enables ES module syntax inside
    // the worker (necessary for our import statements).
    const worker = new Worker(
      new URL("@/workers/worker.ts", import.meta.url),
      { type: "module" }
    );

    worker.addEventListener("message", (event: MessageEvent<WorkerOutboundMessage>) => {
      const { type, data } = event.data;

      switch (type) {
        case "progress":
          callbacksRef.current.onProgress?.(data as WorkerProgressEvent["data"]);
          break;

        case "status": {
          const statusData = data as WorkerStatusEvent["data"];
          if (statusData.status === "ready") isReadyRef.current = true;
          if (statusData.status === "error") isReadyRef.current = false;
          callbacksRef.current.onStatus?.(statusData);
          break;
        }

        case "generation": {
          const genData = data as WorkerGenerationEvent["data"];
          if (genData.status === "token") {
            callbacksRef.current.onToken?.(genData.token);
          } else if (genData.status === "done") {
            callbacksRef.current.onDone?.(genData.text, genData.metrics);
          } else if (genData.status === "error") {
            callbacksRef.current.onError?.(genData.error);
          }
          break;
        }
      }
    });

    worker.addEventListener("error", (err) => {
      console.error("[useLlmWorker] Uncaught worker error:", err);
      callbacksRef.current.onError?.(err.message ?? "Worker crashed unexpectedly");
    });

    workerRef.current = worker;
  }, []);

  // Create worker once on mount; clean up on unmount
  useEffect(() => {
    setupWorker();

    return () => {
      // Terminate the worker on unmount to free GPU/WASM memory
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      isReadyRef.current = false;
    };
  }, [setupWorker]); // Run setup on mount; setupWorker is stable

  const loadModel = useCallback(
    (modelId: string, device: "webgpu" | "wasm" | "auto" = "auto", dtype?: string) => {
      workerRef.current?.postMessage({ type: "load", data: { modelId, device, dtype } });
    },
    []
  );

  const generate = useCallback(
    (
      messages: ChatMessage[],
      opts: { max_new_tokens?: number; temperature?: number; top_p?: number; repetition_penalty?: number } = {}
    ) => {
      workerRef.current?.postMessage({
        type: "generate",
        data: { messages, ...opts },
      });
    },
    []
  );

  const cancel = useCallback(() => {
    if (workerRef.current) {
      console.log("[useLlmWorker] Canceling model load/generation. Terminating worker...");
      workerRef.current.terminate();
      workerRef.current = null;
    }
    isReadyRef.current = false;
    // Respawn a new worker thread so we are ready for subsequent requests
    setupWorker();
  }, [setupWorker]);

  const stopGenerating = useCallback(() => {
    console.log("[useLlmWorker] Sending cancel request to active worker...");
    workerRef.current?.postMessage({ type: "cancel" });
  }, []);

  return {
    loadModel,
    generate,
    cancel,
    stopGenerating,
    get isReady() {
      return isReadyRef.current;
    },
  };
}
