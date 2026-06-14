import { useChatStore } from '@/store/chatStore';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * SettingsPanel
 *
 * Slide-over drawer for configuring generation parameters and the system prompt.
 *
 * Design features (for viva):
 * - Glassmorphism backdrop-blur overlays standard app view.
 * - Interactive slider controls styled to fit the dark zinc theme.
 * - Micro-copy explanations for AI parameters to make it educational and viva-friendly.
 * - Emerald/Teal visual accents matching the application style.
 */
export function SettingsPanel({ isOpen, onClose }: SettingsPanelProps) {
  const systemPrompt = useChatStore((s) => s.systemPrompt);
  const temperature = useChatStore((s) => s.temperature);
  const topP = useChatStore((s) => s.topP);
  const maxNewTokens = useChatStore((s) => s.maxNewTokens);
  const repetitionPenalty = useChatStore((s) => s.repetitionPenalty);
  const updateSettings = useChatStore((s) => s.updateSettings);

  if (!isOpen) return null;

  return (
    <>
      {/* ── Overlay backdrop ── */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── Slide-over panel ── */}
      <div className="fixed inset-y-0 right-0 w-full max-w-md bg-zinc-900 border-l border-zinc-800 shadow-2xl z-50 flex flex-col h-full overflow-hidden text-zinc-100 transition-transform duration-300">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-md">
          <div className="flex items-center gap-2">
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
                d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.43l-1.003.828c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.99l1.005.831a1.125 1.125 0 0 1 .26 1.43l-1.297 2.247a1.125 1.125 0 0 1-1.37.491l-1.216-.456c-.356-.133-.751-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.43l1.004-.83c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z"
              />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </svg>
            <h2 className="text-base font-semibold text-white">Chat Configuration</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close configuration panel"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable content area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* System Prompt Editor */}
          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <label htmlFor="system-prompt" className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                System Prompt
              </label>
              <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded-md font-medium">
                Behavior Controller
              </span>
            </div>
            <textarea
              id="system-prompt"
              rows={5}
              value={systemPrompt}
              onChange={(e) => updateSettings({ systemPrompt: e.target.value })}
              placeholder="Instruct the model how to act..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/20 resize-none font-sans leading-relaxed"
            />
            <p className="text-[11px] text-zinc-500 leading-normal">
              Sets the system instructions injected at the top of the context on every turn. Guides tone, constraints, and roles.
            </p>
          </div>

          <hr className="border-zinc-800" />

          {/* Temperature Parameter */}
          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <label htmlFor="param-temperature" className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Temperature
              </label>
              <span className="text-sm font-bold text-emerald-400 font-mono">{temperature.toFixed(1)}</span>
            </div>
            <input
              id="param-temperature"
              type="range"
              min="0.0"
              max="2.0"
              step="0.1"
              value={temperature}
              onChange={(e) => updateSettings({ temperature: parseFloat(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <div className="flex justify-between text-[10px] text-zinc-600 font-mono">
              <span>Deterministic (0.0)</span>
              <span>Creative (2.0)</span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-normal">
              Controls randomness. Lower values produce focused, repetitive output. Higher values cause creative, diverse, but potentially unstable generation.
            </p>
          </div>

          {/* Top_P Parameter */}
          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <label htmlFor="param-topp" className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Top P (Nucleus)
              </label>
              <span className="text-sm font-bold text-emerald-400 font-mono">{topP.toFixed(2)}</span>
            </div>
            <input
              id="param-topp"
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={topP}
              onChange={(e) => updateSettings({ topP: parseFloat(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <div className="flex justify-between text-[10px] text-zinc-600 font-mono">
              <span>Focused (0.1)</span>
              <span>Full Vocab (1.0)</span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-normal">
              Nucleus sampling. Ignores tail tokens with a low cumulative probability. A setting of 0.9 retains only the most likely top 90% vocabulary choices.
            </p>
          </div>

          {/* Max Tokens Parameter */}
          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <label htmlFor="param-maxtokens" className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Max New Tokens
              </label>
              <span className="text-sm font-bold text-emerald-400 font-mono">{maxNewTokens} tokens</span>
            </div>
            <input
              id="param-maxtokens"
              type="range"
              min="64"
              max="2048"
              step="32"
              value={maxNewTokens}
              onChange={(e) => updateSettings({ maxNewTokens: parseInt(e.target.value, 10) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <div className="flex justify-between text-[10px] text-zinc-600 font-mono">
              <span>64</span>
              <span>2048</span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-normal">
              Restricts the maximum number of new tokens the model generates in a single turn. Higher sizes capture detailed answers but can consume more GPU memory.
            </p>
          </div>

          {/* Repetition Penalty Parameter */}
          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <label htmlFor="param-repetitionpenalty" className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Repetition Penalty
              </label>
              <span className="text-sm font-bold text-emerald-400 font-mono">{repetitionPenalty.toFixed(2)}</span>
            </div>
            <input
              id="param-repetitionpenalty"
              type="range"
              min="1.0"
              max="1.5"
              step="0.05"
              value={repetitionPenalty}
              onChange={(e) => updateSettings({ repetitionPenalty: parseFloat(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <div className="flex justify-between text-[10px] text-zinc-600 font-mono">
              <span>None (1.0)</span>
              <span>Strong (1.5)</span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-normal">
              Discourages repeating generated words. Prevents infinite looping token output. A setting of 1.1 or 1.15 is generally recommended to keep responses fresh.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 bg-zinc-950/40 flex items-center justify-between gap-3">
          <button
            onClick={() =>
              updateSettings({
                systemPrompt:
                  "You are a helpful, concise AI assistant running entirely in the user's browser via WebGPU. " +
                  "No data leaves the device. Respond clearly and accurately. " +
                  "When writing code, always use fenced code blocks with the language identifier.",
                temperature: 0.7,
                topP: 0.9,
                maxNewTokens: 512,
                repetitionPenalty: 1.1,
              })
            }
            className="text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors py-2 px-3 rounded-lg border border-zinc-800 hover:border-zinc-700 bg-zinc-900/30"
          >
            Reset Defaults
          </button>
          <button
            onClick={onClose}
            className="text-xs font-semibold text-zinc-950 bg-emerald-500 hover:bg-emerald-400 transition-colors py-2 px-4 rounded-lg shadow-lg shadow-emerald-500/10 active:scale-95"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </>
  );
}
