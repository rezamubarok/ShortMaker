import React, { useState } from 'react';
import { Clapperboard, KeyRound, Sparkles, Check, X } from 'lucide-react';
import { APP_CONFIG, isLocalDevHost } from '../config/appConfig';
import {
  getActiveGeminiApiKey,
  isCanvasAuthEnvironment,
  setLocalDevGeminiApiKey,
} from '../services/geminiClient';

interface StudioHeaderProps {
  onNewProject?: () => void;
  showNewButton?: boolean;
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  onNewProject,
  showNewButton,
}) => {
  const isCanvas = isCanvasAuthEnvironment();
  const isLocal = isLocalDevHost();
  const [devOpen, setDevOpen] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState(() => getActiveGeminiApiKey());
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveDevKey = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalDevGeminiApiKey(apiKeyDraft);
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      setDevOpen(false);
    }, 900);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#07090f]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-600 shadow-lg shadow-sky-500/20">
            <Clapperboard className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                {APP_CONFIG.brandName}
              </h1>
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                v{APP_CONFIG.version}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              AI Motion Graphics Studio · 9:16 H.264
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {showNewButton && onNewProject && (
            <button
              type="button"
              onClick={onNewProject}
              className="rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-sky-500/60 hover:text-white"
            >
              + Video Baru
            </button>
          )}

          {isCanvas ? (
            <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Gemini Canvas AI</span>
            </div>
          ) : (
            isLocal && (
              <button
                type="button"
                onClick={() => setDevOpen((v) => !v)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  apiKeyDraft
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{apiKeyDraft ? 'Dev Key Siap' : 'Isi Dev Key'}</span>
              </button>
            )
          )}
        </div>
      </div>

      {isLocal && devOpen && (
        <div className="border-t border-slate-800 bg-slate-950/95 px-4 py-3">
          <form
            onSubmit={handleSaveDevKey}
            className="mx-auto flex max-w-6xl flex-wrap items-center gap-2"
          >
            <span className="text-xs font-medium text-slate-400">
              Gemini API Key sementara (hanya tersimpan di sessionStorage localhost):
            </span>
            <input
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder="AIza..."
              className="min-w-[260px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
            >
              {savedNotice ? <Check className="h-3.5 w-3.5" /> : null}
              <span>{savedNotice ? 'Tersimpan' : 'Simpan'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDevOpen(false)}
              className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </header>
  );
};
