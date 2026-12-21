import React, { useState } from 'react';
import { Loader2, RefreshCw, ShieldCheck, Sparkles, Wand2 } from 'lucide-react';
import { MODULE_MAP } from '../config/moduleCatalog';
import type { ShortMakerProject } from '../types/motion';

interface SceneStripRemodelProps {
  project: ShortMakerProject;
  selectedSceneIndex: number;
  onSelectScene: (idx: number) => void;
  onRemodelScene: (sceneIndex: number, instruction: string) => Promise<void>;
  isRemodeling: boolean;
}

export const SceneStripRemodel: React.FC<SceneStripRemodelProps> = ({
  project,
  selectedSceneIndex,
  onSelectScene,
  onRemodelScene,
  isRemodeling,
}) => {
  const [instruction, setInstruction] = useState('');
  const [showContactSheet, setShowContactSheet] = useState(false);

  const activeScene = project.scenes[selectedSceneIndex] ?? project.scenes[0];
  const totalQaFixes =
    project.qaSummary.mechanicalFixes.length +
    project.qaSummary.semanticFixes.length +
    project.qaSummary.visionFixes.length;

  const handleSubmitRemodel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeScene || isRemodeling) return;
    await onRemodelScene(activeScene.index, instruction);
    setInstruction('');
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Project Meta & Auto-QA Badge */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-white">{project.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="rounded-md bg-slate-800 px-2 py-0.5 font-semibold text-sky-300">
                {project.artDirection.styleName}
              </span>
              <span>Suara: {project.ttsVoiceName}</span>
              <span>·</span>
              <span>{project.scenes.length} Adegan</span>
              <span>·</span>
              <span>{project.totalDurationSec.toFixed(1)} dtk</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                QA {project.qaSummary.visionScore ? `${project.qaSummary.visionScore.toFixed(1)}/10` : 'OK'}
                {totalQaFixes > 0 ? ` (${totalQaFixes} fix)` : ''}
              </span>
            </div>
            {project.qaSummary.contactSheetDataUrl && (
              <button
                type="button"
                onClick={() => setShowContactSheet((v) => !v)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
              >
                {showContactSheet ? 'Tutup Audit' : 'Lihat Contact Sheet'}
              </button>
            )}
          </div>
        </div>

        {showContactSheet && project.qaSummary.contactSheetDataUrl && (
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-700 bg-black p-2">
            <img
              src={project.qaSummary.contactSheetDataUrl}
              alt="Vision QA Contact Sheet"
              className="mx-auto max-h-[340px] rounded-lg object-contain"
            />
          </div>
        )}
      </div>

      {/* Scene Strip */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-sky-400" />
            <span>Scene Strip (Klik untuk lompat & remodel)</span>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            Audio & Timing Terkunci
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {project.scenes.map((sc, idx) => {
            const isSelected = idx === selectedSceneIndex;
            const modMeta = MODULE_MAP[sc.moduleType];
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScene(idx)}
                className={`rounded-xl border p-3 text-left transition ${
                  isSelected
                    ? 'border-sky-400 bg-sky-500/12 shadow-md shadow-sky-500/10'
                    : 'border-slate-800 bg-[#07090f]/70 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-extrabold text-sky-400">
                    #{idx + 1} · {sc.startSec.toFixed(1)}s–{sc.endSec.toFixed(1)}s
                  </span>
                  <span className="truncate rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                    {modMeta?.label || sc.moduleType}
                  </span>
                </div>
                <div className="mt-1.5 truncate text-xs font-bold text-white">
                  {sc.headline}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-400">
                  “{sc.narration}”
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Per-Scene AI Remodel Box */}
      {activeScene && (
        <form
          onSubmit={handleSubmitRemodel}
          className="rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-indigo-950/40 via-slate-900 to-slate-900 p-4"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-300">
              <Wand2 className="h-4 w-4" />
              <span>
                AI Remodel Adegan #{activeScene.index + 1} (
                {MODULE_MAP[activeScene.moduleType]?.label || activeScene.moduleType})
              </span>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              Transisi: {activeScene.transitionIn}
            </span>
          </div>

          <p className="mb-3 rounded-lg bg-black/30 px-3 py-2 text-[11px] italic text-slate-300">
            VO: “{activeScene.narration}”
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={instruction}
              disabled={isRemodeling}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Instruksi opsional (mis. 'ganti jadi grafik batang', 'pakai karakter kaget', 'gaya koran Vox')..."
              className="flex-1 rounded-xl border border-slate-700 bg-[#07090f] px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400"
            />
            <button
              type="submit"
              disabled={isRemodeling}
              className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-indigo-400 disabled:opacity-55"
            >
              {isRemodeling ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Remodeling...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>AI Remodel Scene Ini</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
