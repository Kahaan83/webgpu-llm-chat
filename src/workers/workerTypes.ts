// ─── Shared message contract between main thread and the LLM Web Worker ───────
// Defining types in a single file avoids duplication and ensures the hook and
// worker always agree on the message shape — crucial for a postMessage-based API
// where TypeScript cannot check across thread boundaries at runtime.

// ─── Outbound: messages FROM main thread TO worker ───────────────────────────

export interface WorkerLoadMessage {
  type: "load";
  data: {
    modelId: string;
    device?: "webgpu" | "wasm" | "auto";
    dtype?: string;
  };
}

export interface WorkerGenerateMessage {
  type: "generate";
  data: {
    messages: ChatMessage[];
    max_new_tokens?: number;
    temperature?: number;
    top_p?: number;
    repetition_penalty?: number;
  };
}

export interface WorkerCancelMessage {
  type: "cancel";
}

export type WorkerInboundMessage = WorkerLoadMessage | WorkerGenerateMessage | WorkerCancelMessage;

// ─── Inbound: messages FROM worker TO main thread ────────────────────────────

// Sent while model weights are being downloaded, one event per file chunk
export interface WorkerProgressEvent {
  type: "progress";
  data: {
    status: "initiate" | "download" | "progress" | "done" | string;
    name: string;    // Model repo id, e.g. 'onnx-community/Llama-3.2-1B-Instruct'
    file: string;    // Current file being downloaded, e.g. 'onnx/model_q4f16.onnx'
    progress: number; // 0–100 percentage
    loaded: number;  // bytes received so far
    total: number;   // total file size in bytes
  };
}

// Sent when worker status changes (loading/ready/error)
export interface WorkerStatusEvent {
  type: "status";
  data: {
    status: "loading" | "ready" | "error";
    modelId?: string;
    device?: string;
    dtype?: string;
    error?: string;
  };
}

// Sent during and after text generation
export interface WorkerGenerationEvent {
  type: "generation";
  data:
    | { status: "start" }
    | { status: "token"; token: string }    // incremental token chunk
    | { 
        status: "done"; 
        text: string;
        metrics?: {
          ttft: number;
          tokensPerSec: number;
          tokenCount: number;
          device: string;
        };
      }      // final assembled response with metrics
    | { status: "error"; error: string };
}

export type WorkerOutboundMessage =
  | WorkerProgressEvent
  | WorkerStatusEvent
  | WorkerGenerationEvent;

// ─── Shared domain types ──────────────────────────────────────────────────────

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

// Model configuration — kept in one place so it's trivial to swap/benchmark models
export const MODEL_CONFIGS = [
  {
    id: "onnx-community/Llama-3.2-1B-Instruct",
    label: "Llama 3.2 1B Instruct",
    description: "Best quality on WebGPU (q4f16), ~1.2 GB",
    defaultDtype: { webgpu: "q4f16", wasm: "q8" },
  },
  {
    id: "onnx-community/Qwen2.5-0.5B-Instruct",
    label: "Qwen 2.5 0.5B Instruct",
    description: "Fastest first-token, great for demos (~500 MB)",
    defaultDtype: { webgpu: "q4f16", wasm: "q8" },
  },
  {
    id: "HuggingFaceTB/SmolLM2-1.7B-Instruct",
    label: "SmolLM2 1.7B Instruct",
    description: "Balanced quality/speed on WASM (~1 GB)",
    defaultDtype: { webgpu: "q4f16", wasm: "q8" },
  },
] as const;

export type ModelId = (typeof MODEL_CONFIGS)[number]["id"];
