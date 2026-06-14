import { useState, useRef, useEffect } from 'react';
import { useLlmWorker } from '@/hooks/useLlmWorker';
import { ModelLoader } from '@/components/ModelLoader';
import type { FileProgress } from '@/components/ModelLoader';
import { ChatLayout } from '@/components/ChatLayout';
import { useChatStore, buildWorkerMessages } from '@/store/chatStore';

type LoaderStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * App — Root component and system orchestrator
 *
 * Updates for Phase 4 (for viva):
 * - Bootstraps historic conversation lists from IndexedDB via `loadConversations()` on mount.
 * - Passes active settings parameters (systemPrompt, temperature, topP, maxNewTokens) from Zustand
 *   directly into the worker generation call.
 * - Passes the `stopGenerating` callback down the UI layout to hook into the InputBar's Stop button,
 *   supporting graceful interrupt without reloading the model weights.
 */
function App() {
  // Controls which top-level view is rendered
  const [phase, setPhase] = useState<'loader' | 'chat'>('loader');

  // ── Loader-phase UI state (owned here, passed to ModelLoader as props) ────────
  const [loaderStatus, setLoaderStatus] = useState<LoaderStatus>('idle');
  const [loaderError, setLoaderError] = useState<string | null>(null);
  const [fileProgressMap, setFileProgressMap] = useState<Record<string, FileProgress>>({});
  const [overallProgress, setOverallProgress] = useState(0);
  const [currentFile, setCurrentFile] = useState('');

  const fileProgressRef = useRef<Record<string, FileProgress>>({});

  // Pull Zustand actions and state loaders
  const { setModelInfo, appendToken, finalizeAssistantMessage, setError, loadConversations } =
    useChatStore();

  // Load saved historic threads from IndexedDB on startup
  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // ── Single shared worker instance ─────────────────────────────────────────────
  const { loadModel, generate, cancel, stopGenerating } = useLlmWorker({
    onStatus(data) {
      setLoaderStatus(data.status);

      if (data.status === 'ready') {
        setOverallProgress(100);
        setModelInfo({
          modelId: data.modelId ?? '',
          device: data.device ?? '',
          dtype: data.dtype ?? '',
        });
        setPhase('chat');
      } else if (data.status === 'error') {
        setLoaderError(data.error ?? 'Unknown error');
      }
    },

    onProgress(data) {
      if (!data.file) return;
      const filename = data.file.split('/').pop() ?? data.file;
      setCurrentFile(filename);

      const updated: Record<string, FileProgress> = {
        ...fileProgressRef.current,
        [data.file]: {
          file: filename,
          progress: Math.round(data.progress ?? 0),
          loaded: data.loaded ?? 0,
          total: data.total ?? 0,
        },
      };
      fileProgressRef.current = updated;
      setFileProgressMap({ ...updated });

      const entries = Object.values(updated).filter((f) => f.total > 0);
      if (entries.length > 0) {
        const totalBytes = entries.reduce((s, f) => s + f.total, 0);
        const loadedBytes = entries.reduce((s, f) => s + f.loaded, 0);
        setOverallProgress(
          Math.min(100, Math.round((loadedBytes / totalBytes) * 100))
        );
      }
    },

    onToken(token) {
      appendToken(token);
    },

    onDone(text, metrics) {
      finalizeAssistantMessage(text, metrics);
    },

    onError(error) {
      setError(error);
    },
  });

  // ── Loader action handlers ─────────────────────────────────────────────────

  function handleLoad(
    modelId: string,
    device: 'auto' | 'webgpu' | 'wasm',
    dtype: 'auto' | 'q4f16' | 'q4'
  ) {
    setLoaderStatus('loading');
    setLoaderError(null);
    setFileProgressMap({});
    fileProgressRef.current = {};
    setOverallProgress(0);
    setCurrentFile('');
    loadModel(modelId, device, dtype === 'auto' ? undefined : dtype);
  }

  function handleCancel() {
    cancel();
    setLoaderStatus('idle');
    setFileProgressMap({});
    fileProgressRef.current = {};
    setOverallProgress(0);
    setCurrentFile('');
    setLoaderError(null);
  }

  // ── Chat action handlers ───────────────────────────────────────────────────

  function handleSend(text: string) {
    // 1. Save user turn synchronously to store
    useChatStore.getState().addUserMessage(text);
    
    // 2. Fetch the updated messages and active configuration settings
    const state = useChatStore.getState();
    const updatedMessages = state.messages;
    
    // 3. Kick off generation on the worker, passing parameters down
    generate(buildWorkerMessages(updatedMessages, state.systemPrompt), {
      temperature: state.temperature,
      top_p: state.topP,
      max_new_tokens: state.maxNewTokens,
      repetition_penalty: state.repetitionPenalty
    });
  }

  function handleStop() {
    stopGenerating();
  }

  function handleSwitchModel() {
    setPhase('loader');
    setLoaderStatus('idle');
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  if (phase === 'loader') {
    return (
      <ModelLoader
        status={loaderStatus}
        errorMsg={loaderError}
        fileProgressMap={fileProgressMap}
        overallProgress={overallProgress}
        currentFile={currentFile}
        onLoad={handleLoad}
        onCancel={handleCancel}
      />
    );
  }

  return <ChatLayout onSend={handleSend} onStop={handleStop} onSwitchModel={handleSwitchModel} />;
}

export default App;
