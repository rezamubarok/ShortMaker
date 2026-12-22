import React from 'react';
import { BellRing, Clock, Globe, Palette, Sparkles, Wand2 } from 'lucide-react';
import { APP_CONFIG, DURATION_PRESETS } from '../config/appConfig';
import { STYLE_FAMILY_LIST } from '../config/styleFamilies';
import type { CtaPlatformMode, DurationPreset, LanguageCode, StyleFamilyId } from '../types/motion';

interface PromptComposerProps {
  prompt: string;
  onPromptChange: (val: string) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  ctaMode: CtaPlatformMode;
  onCtaModeChange: (mode: CtaPlatformMode) => void;
  durationPreset: DurationPreset;
  onDurationChange: (preset: DurationPreset) => void;
  styleOverride: StyleFamilyId | 'auto';
  onStyleChange: (style: StyleFamilyId | 'auto') => void;
  onGenerate: () => void;
  isGenerating: boolean;
  errorMessage?: string | null;
}

export const PromptComposer: React.FC<PromptComposerProps> = ({
  prompt,
  onPromptChange,
  language,
  onLanguageChange,
  ctaMode,
  onCtaModeChange,
  durationPreset,
  onDurationChange,
  styleOverride,
  onStyleChange,
  onGenerate,
  isGenerating,
  errorMessage,
}) => {
  const quickIdeas = APP_CONFIG.quickPrompts[language];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    onGenerate();
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <div className="mb-8 text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3.5 py-1 text-xs font-semibold text-sky-300">
          <Sparkles className="h-3.5 w-3.5" />
          <span>45 Modul Motion Grafik + Ilustrasi AI + Auto CTA · Vision QA</span>
        </div>
        <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Ubah 1 Topik Jadi Video Motion Grafik{' '}
          <span className="bg-gradient-to-r from-sky-400 via-indigo-400 to-amber-300 bg-clip-text text-transparent">
            Level Agensi
          </span>
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm text-slate-400">
          Bukan slideshow statis. AI otomatis meracik naskah natural ID/EN, suara TTS + SFX sinkron,
          42+ modul visual dinamis, Bold Karaoke Captions, lalu mengaudit visualnya sebelum siap
          diunduh ke MP4 H.264.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-6"
      >
        <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
          Prompt Topik Video (atau tempel brief singkat)
        </label>
        <textarea
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          rows={3}
          disabled={isGenerating}
          placeholder={
            language === 'id'
              ? 'Contoh: Kenapa tidur kurang dari 6 jam diam-diam merusak fokus dan daya ingat otak...'
              : 'Example: How Nvidia quietly built a $3 trillion AI monopoly while everyone missed the shift...'
          }
          className="w-full resize-none rounded-xl border border-slate-700/80 bg-[#07090f] p-3.5 text-sm leading-relaxed text-white placeholder-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
        />

        {/* Control Bar */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Language Toggle */}
          <div className="rounded-xl border border-slate-800 bg-[#07090f]/80 p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              <span>Bahasa & TTS</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['id', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => onLanguageChange(code)}
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    language === code
                      ? 'bg-sky-500 text-slate-950 shadow-sm'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {code === 'id' ? 'Indonesia' : 'English US'}
                </button>
              ))}
            </div>
          </div>

          {/* CTA Platform Toggle (Follow vs Subscribe) */}
          <div className="rounded-xl border border-slate-800 bg-[#07090f]/80 p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <BellRing className="h-3.5 w-3.5 text-rose-400" />
              <span>CTA Penutup</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onCtaModeChange('follow')}
                className={`rounded-lg py-1.5 text-xs font-bold transition ${
                  ctaMode === 'follow'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                }`}
                title="Untuk TikTok & Instagram Reels"
              >
                Follow
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onCtaModeChange('subscribe')}
                className={`rounded-lg py-1.5 text-xs font-bold transition ${
                  ctaMode === 'subscribe'
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                }`}
                title="Untuk YouTube Shorts"
              >
                Subscribe
              </button>
            </div>
            <div className="mt-1 text-center font-mono text-[10px] text-slate-400">
              {ctaMode === 'subscribe' ? 'YouTube Shorts' : 'TikTok / Reels'}
            </div>
          </div>

          {/* Duration Preset */}
          <div className="rounded-xl border border-slate-800 bg-[#07090f]/80 p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span>Durasi Video</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['quick', 'standard', 'deep'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => onDurationChange(preset)}
                  className={`rounded-lg px-1 py-1.5 text-[11px] font-bold transition ${
                    durationPreset === preset
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                  }`}
                  title={DURATION_PRESETS[preset].rangeLabel}
                >
                  {DURATION_PRESETS[preset].label}
                </button>
              ))}
            </div>
            <div className="mt-1 text-center font-mono text-[10px] text-slate-400">
              {DURATION_PRESETS[durationPreset].rangeLabel}
            </div>
          </div>

          {/* Style Family */}
          <div className="rounded-xl border border-slate-800 bg-[#07090f]/80 p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Palette className="h-3.5 w-3.5 text-violet-400" />
              <span>Gaya Visual</span>
            </div>
            <select
              value={styleOverride}
              disabled={isGenerating}
              onChange={(e) => onStyleChange(e.target.value as StyleFamilyId | 'auto')}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-100 outline-none focus:border-violet-400"
            >
              <option value="auto">Auto Art-Director (Anti-Repetisi)</option>
              {STYLE_FAMILY_LIST.map((s) => (
                <option key={s.styleFamily} value={s.styleFamily}>
                  {s.styleName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMessage && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={!prompt.trim() || isGenerating}
          className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-sky-400 via-indigo-500 to-violet-500 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Wand2 className="h-4 w-4" />
          <span>Generate Video Motion Grafik (Auto-Pilot)</span>
        </button>
      </form>

      {/* Quick Prompt Chips */}
      <div className="mt-5">
        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Contoh Ide Cepat ({language === 'id' ? 'Indonesia' : 'English'}):
        </div>
        <div className="flex flex-wrap gap-2">
          {quickIdeas.map((idea) => (
            <button
              key={idea}
              type="button"
              disabled={isGenerating}
              onClick={() => onPromptChange(idea)}
              className="rounded-full border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-left text-xs text-slate-300 transition hover:border-sky-500/50 hover:text-white"
            >
              {idea}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
