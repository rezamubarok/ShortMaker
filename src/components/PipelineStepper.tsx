import React from 'react';
import { CheckCircle2, Circle, Loader2, AlertCircle } from 'lucide-react';
import type { PipelineStageState } from '../types/motion';

interface PipelineStepperProps {
  stages: PipelineStageState[];
  prompt: string;
}

export const PipelineStepper: React.FC<PipelineStepperProps> = ({ stages, prompt }) => {
  const completedCount = stages.filter((s) => s.status === 'done').length;
  const pct = Math.round((completedCount / Math.max(1, stages.length)) * 100);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Auto-Pilot Multi-Step Pipeline
            </div>
            <h3 className="mt-1 line-clamp-1 text-base font-bold text-white">{prompt}</h3>
          </div>
          <span className="rounded-full bg-sky-500/15 px-3 py-1 font-mono text-xs font-extrabold text-sky-300">
            {pct}%
          </span>
        </div>

        <div className="mb-6 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-indigo-500 to-emerald-400 transition-all duration-500"
            style={{ width: `${Math.max(8, pct)}%` }}
          />
        </div>

        <div className="space-y-2.5">
          {stages.map((st) => (
            <div
              key={st.id}
              className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 transition ${
                st.status === 'running'
                  ? 'border-sky-500/50 bg-sky-500/10'
                  : st.status === 'done'
                    ? 'border-emerald-500/25 bg-emerald-500/5'
                    : st.status === 'error'
                      ? 'border-rose-500/40 bg-rose-500/10'
                      : 'border-slate-800/80 bg-[#07090f]/50 opacity-60'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {st.status === 'running' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                ) : st.status === 'done' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : st.status === 'error' ? (
                  <AlertCircle className="h-4 w-4 text-rose-400" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-600" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-100">{st.label}</div>
                {st.detail && (
                  <div className="mt-0.5 text-[11px] text-slate-400">{st.detail}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
