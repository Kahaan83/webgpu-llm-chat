import { pipeline, env, TextStreamer, InterruptableStoppingCriteria } from "@huggingface/transformers";

// Disable local model loading from standard paths (models must be loaded from Hugging Face Hub)
env.allowLocalModels = false;

// Avoid declaring DedicatedWorkerGlobalScope since we use the default DOM type library

// Singleton instances for model caching
let generator: any = null;
let currentModelId = "";
let currentDevice = "";
let currentDtype = "";

// Track stopping criteria for graceful generation cancellation
let activeStoppingCriteria: any = null;

/**
 * Checks if WebGPU is supported and available in the current browser worker scope.
 */
async function checkWebGPUSupport(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) {
    return false;
  }
  try {
    const adapter = await navigator.gpu.requestAdapter();
    return !!adapter;
  } catch (e) {
    return false;
  }
}

// Handle messages from the main thread
self.addEventListener("message", async (event: MessageEvent) => {
  const { type, data } = event.data;

  switch (type) {
    case "load":
      await handleLoad(data);
      break;
    case "generate":
      await handleGenerate(data);
      break;
    case "cancel":
      if (activeStoppingCriteria) {
        console.log("[LlmWorker] Cancel requested. Interrupting active generation pass...");
        activeStoppingCriteria.interrupt();
      }
      break;
    default:
      console.warn(`[LlmWorker] Unknown message type: ${type}`);
  }
});

interface LoadData {
  modelId: string;
  device?: "webgpu" | "wasm" | "auto";
  dtype?: string;
}

/**
 * Loads the specified model and tokenizer using the transformers.js pipeline.
 */
async function handleLoad({ modelId, device = "auto", dtype }: LoadData) {
  try {
    self.postMessage({ type: "status", data: { status: "loading", modelId } });

    // WebGPU detection and fallback
    let targetDevice = device;
    if (device === "auto") {
      const isWebGPUSupported = await checkWebGPUSupport();
      targetDevice = isWebGPUSupported ? "webgpu" : "wasm";
    }

    // Default to q4f16 on WebGPU and q8 on WASM as per requirements
    let targetDtype = dtype;
    if (!targetDtype) {
      targetDtype = targetDevice === "webgpu" ? "q4f16" : "q8";
    }

    console.log(`[LlmWorker] Loading ${modelId} on ${targetDevice} using ${targetDtype}...`);

    // Clean up previous model instance to free memory before loading next one
    if (generator) {
      generator = null;
    }

    // Initialize pipeline with progress tracking
    generator = await pipeline("text-generation", modelId, {
      device: targetDevice as any,
      dtype: targetDtype as any,
      progress_callback: (progressInfo: any) => {
        // Send file-by-file progress updates (status, file, progress percent, bytes loaded/total)
        self.postMessage({
          type: "progress",
          data: {
            status: progressInfo.status, // e.g. 'downloading', 'done'
            name: progressInfo.name,     // e.g. 'onnx-community/Llama-3.2-1B-Instruct'
            file: progressInfo.file,     // e.g. 'onnx/model_q4f16.onnx'
            progress: progressInfo.progress ?? 0, // percentage 0-100
            loaded: progressInfo.loaded ?? 0,
            total: progressInfo.total ?? 0
          }
        });
      }
    });

    currentModelId = modelId;
    currentDevice = targetDevice;
    currentDtype = targetDtype;

    self.postMessage({
      type: "status",
      data: {
        status: "ready",
        modelId,
        device: targetDevice,
        dtype: targetDtype
      }
    });
  } catch (error: any) {
    console.error("[LlmWorker] Model loading failed:", error);
    self.postMessage({
      type: "status",
      data: {
        status: "error",
        error: error.message || String(error)
      }
    });
  }
}

interface GenerateData {
  messages: Array<{ role: string; content: string }>;
  max_new_tokens?: number;
  temperature?: number;
  top_p?: number;
  repetition_penalty?: number;
}

/**
 * Runs inference on the loaded pipeline using a text streamer to send tokens back incrementally.
 */
async function handleGenerate({
  messages,
  max_new_tokens = 512,
  temperature = 0.7,
  top_p = 0.9,
  repetition_penalty = 1.1
}: GenerateData) {
  if (!generator) {
    self.postMessage({
      type: "generation",
      data: {
        status: "error",
        error: "Model not loaded. Please select and load a model first."
      }
    });
    return;
  }

  try {
    console.log(`[LlmWorker] Generating response using model ${currentModelId} on ${currentDevice} (${currentDtype})...`);
    self.postMessage({ type: "generation", data: { status: "start" } });

    // Initialize/reset stopping criteria for this pass
    activeStoppingCriteria = new InterruptableStoppingCriteria();

    const startTime = performance.now();
    let firstTokenTime = 0;
    let tokenCount = 0;

    // Set up real-time token streaming using TextStreamer with custom callback
    const streamer = new TextStreamer(generator.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (tokenText: string) => {
        if (tokenCount === 0) {
          firstTokenTime = performance.now();
        }
        tokenCount++;
        self.postMessage({
          type: "generation",
          data: { status: "token", token: tokenText }
        });
      }
    });

    // Run pipeline inference
    const output = await generator(messages, {
      max_new_tokens,
      temperature,
      top_p,
      repetition_penalty,
      streamer,
      do_sample: temperature > 0,
      stopping_criteria: activeStoppingCriteria
    });

    // Process output response (Transformers.js v3 chat templates return a list of message objects)
    let responseText = "";
    if (Array.isArray(output) && output.length > 0) {
      const generated = output[0];
      if (generated && typeof generated === "object" && "generated_text" in generated) {
        const generatedText = generated.generated_text;
        if (Array.isArray(generatedText)) {
          const lastMsg = generatedText[generatedText.length - 1];
          responseText = lastMsg ? lastMsg.content : "";
        } else if (typeof generatedText === "string") {
          responseText = generatedText;
        }
      }
    }

    const endTime = performance.now();
    const ttft = firstTokenTime > 0 ? Math.round(firstTokenTime - startTime) : 0;
    const totalGenTime = endTime - startTime;
    const activeGenDurationMs = totalGenTime - ttft;
    const tokensPerSec = tokenCount > 0 && activeGenDurationMs > 0
      ? parseFloat((tokenCount / (activeGenDurationMs / 1000)).toFixed(1))
      : 0;

    self.postMessage({
      type: "generation",
      data: {
        status: "done",
        text: responseText,
        metrics: {
          ttft,
          tokensPerSec,
          tokenCount,
          device: currentDevice
        }
      }
    });
  } catch (error: any) {
    console.error("[LlmWorker] Text generation failed:", error);
    self.postMessage({
      type: "generation",
      data: {
        status: "error",
        error: error.message || String(error)
      }
    });
  }
}
