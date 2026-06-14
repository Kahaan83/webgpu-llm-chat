import { useState } from 'react';
import { MODEL_CONFIGS } from '@/workers/workerTypes';
import type { ModelId } from '@/workers/workerTypes';
import { clsx } from 'clsx';

// ─── Types ────────────────────────────────────────────────────────────────────

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Per-file download progress — matches what useLlmWorker's onProgress emits */
export interface FileProgress {
  file: string;
  progress: number; // 0–100
  loaded: number;   // bytes received so far
  total: number;    // total file size in bytes
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

// ─── Props ────────────────────────────────────────────────────────────────────

/**
 * ModelLoaderProps
 *
 * Phase 3 refactor (for viva):
 * ModelLoader was previously a "fat" component that owned the useLlmWorker hook.
 * In Phase 3 it becomes a pure display component — it receives status and progress
 * data as props from App.tsx (which now owns the single worker instance).
 *
 * This is the "lifting state up" pattern combined with "dependency injection":
 * - The child (ModelLoader) declares WHAT it needs (props interface)
 * - The parent (App) provides it, ensuring only one worker is ever spawned
 * - Separation of concerns: ModelLoader = UI; App = orchestration
 */
interface ModelLoaderProps {
  /** Current worker loading status, driven by onStatus callback in App */
  status: LoadStatus;
  /** Error message (set when status === 'error') */
  errorMsg: string | null;
  /** Per-file download progress map (keyed by file path) */
  fileProgressMap: Record<string, FileProgress>;
  /** Weighted overall progress 0–100 */
  overallProgress: number;
  /** Filename currently being downloaded */
  currentFile: string;
  /** Trigger a model load for the given model ID, device backend, and precision type */
  onLoad: (
    modelId: string,
    device: 'auto' | 'webgpu' | 'wasm',
    dtype: 'auto' | 'q4f16' | 'q4'
  ) => void;
  /** Cancel an in-progress download */
  onCancel: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ModelLoader({
  status,
  errorMsg,
  fileProgressMap,
  overallProgress,
  currentFile,
  onLoad,
  onCancel,
}: ModelLoaderProps) {
  // Model selection state is purely local
  const [selectedModelId, setSelectedModelId] = useState<ModelId>(MODEL_CONFIGS[0].id);
  const [selectedDevice, setSelectedDevice] = useState<'auto' | 'webgpu' | 'wasm'>('auto');
  const [selectedDtype, setSelectedDtype] = useState<'auto' | 'q4f16' | 'q4'>('auto');

  const progressEntries = Object.values(fileProgressMap);

  // Trigger load with selections
  function handleLoad() {
    if (status === 'loading') return;
    onLoad(selectedModelId, selectedDevice, selectedDtype);
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center p-4">
      {/* ── Header ── */}
      <div className="mb-8 text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium mb-4">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          100% Local · Zero Data Sent
        </div>
        <h1 className="text-3xl font-bold text-white tracking-tight">Private AI Chat</h1>
        <p className="text-zinc-400 text-sm max-w-sm">
          The model runs entirely in your browser via WebGPU. Nothing leaves your device.
        </p>
      </div>

      {/* ── Selection card ── */}
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-5">

        {/* Model picker */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
            Select Model
          </label>
          <div className="space-y-2">
            {MODEL_CONFIGS.map((model) => (
              <button
                key={model.id}
                type="button"
                id={`model-option-${model.id.replace(/\//g, '-')}`}
                disabled={status === 'loading'}
                onClick={() => setSelectedModelId(model.id)}
                className={clsx(
                  'w-full text-left rounded-xl border px-4 py-3 transition-all duration-150',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
                  selectedModelId === model.id
                    ? 'border-emerald-500 bg-emerald-500/10 text-white'
                    : 'border-zinc-700 bg-zinc-800/50 text-zinc-300 hover:border-zinc-600 hover:bg-zinc-800'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{model.label}</span>
                  {selectedModelId === model.id && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  )}
                </div>
                <p className="text-xs text-zinc-500 mt-0.5">{model.description}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Advanced Diagnostics (Device and Precision) */}
        {status !== 'loading' && (
          <div className="space-y-4 pt-3 border-t border-zinc-800/85">
            {/* Backend execution device */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider block">
                Execution Backend
              </label>
              <div className="flex gap-2">
                {(['auto', 'wasm'] as const).map((dev) => (
                  <button
                    key={dev}
                    type="button"
                    onClick={() => setSelectedDevice(dev)}
                    className={clsx(
                      'flex-1 py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center',
                      selectedDevice === dev
                        ? 'border-emerald-500 bg-emerald-500/10 text-white'
                        : 'border-zinc-800 bg-zinc-950/40 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    )}
                  >
                    {dev === 'auto' ? 'Auto (WebGPU)' : 'Force WASM (CPU)'}
                  </button>
                ))}
              </div>
            </div>

            {/* Precision dtype (only for WebGPU auto) */}
            {selectedDevice === 'auto' && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider block">
                  WebGPU Precision Mode
                </label>
                <div className="flex gap-2">
                  {(['auto', 'q4'] as const).map((dt) => (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => setSelectedDtype(dt)}
                      className={clsx(
                        'flex-1 py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center',
                        selectedDtype === dt
                          ? 'border-emerald-500 bg-emerald-500/10 text-white'
                          : 'border-zinc-800 bg-zinc-950/40 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      )}
                    >
                      {dt === 'auto' ? 'Standard (q4f16)' : 'Precise (q4 FP32)'}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-zinc-500 leading-snug">
                  * Select **Precise (q4 FP32)** if standard mode causes gibberish or freezes. Useful for integrated Intel/AMD graphic chips.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ── Progress area (loading only) ── */}
        {status === 'loading' && (
          <div className="space-y-3 pt-1">
            {/* Overall bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-400">
                <span className="truncate max-w-[70%]">{currentFile || 'Preparing…'}</span>
                <span className="font-mono tabular-nums">{overallProgress}%</span>
              </div>
              <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-300"
                  style={{ width: `${overallProgress}%` }}
                />
              </div>
            </div>

            {/* Per-file rows */}
            {progressEntries.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {progressEntries.map((fp) => (
                  <div key={fp.file} className="space-y-0.5">
                    <div className="flex justify-between text-[10px] text-zinc-500">
                      <span className="truncate max-w-[65%] font-mono">{fp.file}</span>
                      <span className="font-mono tabular-nums">
                        {fp.total > 0
                          ? `${formatBytes(fp.loaded)} / ${formatBytes(fp.total)}`
                          : `${fp.progress}%`}
                      </span>
                    </div>
                    <div className="h-0.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={clsx(
                          'h-full rounded-full transition-all duration-200',
                          fp.progress >= 100 ? 'bg-emerald-500' : 'bg-emerald-500/60'
                        )}
                        style={{ width: `${fp.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-zinc-500 text-center">
              Files are cached after the first download — subsequent loads are instant.
            </p>
          </div>
        )}

        {/* ── Success state ── */}
        {status === 'ready' && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
            <span className="text-emerald-400 text-sm">✓</span>
            <span className="text-emerald-400 text-xs font-medium">Model ready</span>
          </div>
        )}

        {/* ── Error state ── */}
        {status === 'error' && (
          <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
            <span className="font-semibold">Error: </span>{errorMsg}
          </div>
        )}

        {/* ── Load / Cancel button ── */}
        {status === 'loading' ? (
          <button
            id="cancel-model-btn"
            type="button"
            onClick={onCancel}
            className={clsx(
              'w-full py-3 rounded-xl font-semibold text-sm transition-all duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500',
              'bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 text-red-200 active:scale-[0.98]'
            )}
          >
            Cancel Download
          </button>
        ) : (
          <button
            id="load-model-btn"
            type="button"
            onClick={handleLoad}
            className={clsx(
              'w-full py-3 rounded-xl font-semibold text-sm transition-all duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500',
              'bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white shadow-lg shadow-emerald-900/30'
            )}
          >
            {status === 'error' ? 'Retry Load' : 'Load Model'}
          </button>
        )}

        <p className="text-center text-[11px] text-zinc-600">
          WebGPU auto-detected · Falls back to WASM if unavailable
        </p>
      </div>
    </div>
  );
}
