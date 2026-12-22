import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Eye,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { STAGE_BOUNDS } from '../config/appConfig';
import { findActiveSceneIndex, renderProjectFrame } from '../engine/masterRenderer';
import { exportProjectToMp4, type Mp4ExportProgress } from '../engine/mp4Exporter';
import type { AssetCache, ExportFps, ShortMakerProject } from '../types/motion';

interface PreviewPlayerProps {
  project: ShortMakerProject;
  assets: AssetCache;
  currentTimeSec: number;
  onTimeChange: (t: number) => void;
  onActiveSceneChange: (sceneIdx: number) => void;
}

export const PreviewPlayer: React.FC<PreviewPlayerProps> = ({
  project,
  assets,
  currentTimeSec,
  onTimeChange,
  onActiveSceneChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playStartWallRef = useRef<number>(0);
  const playStartAudioCtxRef = useRef<number | null>(null);
  const playOffsetRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [exportFps, setExportFps] = useState<ExportFps>(30);
  const [exporting, setExporting] = useState(false);
  const [exportProg, setExportProg] = useState<Mp4ExportProgress | null>(null);
  const [exportInfo, setExportInfo] = useState<string | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [readyDownload, setReadyDownload] = useState<{
    url: string;
    filename: string;
    sizeMb: string;
  } | null>(null);

  const stopPlayback = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceRef.current = null;
    }
    setIsPlaying(false);
  };

  // Cleanup audio & persistent blob URL on unmount or project swap
  useEffect(() => {
    stopPlayback();
    setReadyDownload((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    setExportInfo(null);
    setExportErr(null);
    return () => {
      stopPlayback();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
    };
  }, [project.id]);

  // Render static frame whenever scrubbed, remodeled, or overlay toggled
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderProjectFrame(ctx, project, currentTimeSec, assets, {
      showSafeZoneOverlay: showSafeZones,
    });
    const idx = findActiveSceneIndex(project.scenes, currentTimeSec);
    if (idx >= 0) onActiveSceneChange(idx);
  }, [project, assets, currentTimeSec, showSafeZones]);

  const startPlayback = async (fromSec: number) => {
    stopPlayback();
    const startAt = fromSec >= project.totalDurationSec - 0.1 ? 0 : fromSec;
    playOffsetRef.current = startAt;

    playStartAudioCtxRef.current = null;
    if (project.audioBuffer) {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }
      const actx = audioCtxRef.current;
      if (actx.state === 'suspended') {
        await actx.resume().catch(() => undefined);
      }
      const src = actx.createBufferSource();
      src.buffer = project.audioBuffer;
      src.connect(actx.destination);
      // Schedule with tiny 20ms lookahead & lock visual RAF directly to AudioContext hardware clock
      const scheduledStart = actx.currentTime + 0.02;
      src.start(scheduledStart, startAt);
      sourceRef.current = src;
      playStartAudioCtxRef.current = scheduledStart;
    }

    playStartWallRef.current = performance.now();
    setIsPlaying(true);

    const tick = () => {
      let elapsed: number;
      const actx = audioCtxRef.current;
      if (actx && playStartAudioCtxRef.current !== null && actx.state === 'running') {
        const latency =
          (typeof actx.outputLatency === 'number' && actx.outputLatency > 0
            ? actx.outputLatency
            : actx.baseLatency || 0);
        elapsed = Math.max(0, actx.currentTime - playStartAudioCtxRef.current - latency);
      } else {
        elapsed = (performance.now() - playStartWallRef.current) / 1000;
      }
      const nowT = playOffsetRef.current + elapsed;

      if (nowT >= project.totalDurationSec) {
        onTimeChange(project.totalDurationSec);
        stopPlayback();
        return;
      }

      onTimeChange(nowT);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      void startPlayback(currentTimeSec);
    }
  };

  const handleScrub = (val: number) => {
    if (isPlaying) stopPlayback();
    onTimeChange(val);
  };

  const handleExportMp4 = async () => {
    if (exporting) return;
    stopPlayback();
    setExporting(true);
    setExportErr(null);
    setExportInfo(null);
    if (readyDownload?.url) {
      URL.revokeObjectURL(readyDownload.url);
      setReadyDownload(null);
    }

    try {
      const res = await exportProjectToMp4(project, assets, exportFps, (p) => {
        setExportProg(p);
      });
      const url = URL.createObjectURL(res.blob);
      const sizeMb = (res.sizeBytes / (1024 * 1024)).toFixed(1);
      // Keep blob URL alive persistently (NEVER revoke after 4s — mobile browsers need extra time!)
      setReadyDownload({ url, filename: res.filename, sizeMb });

      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();

      setExportInfo(
        `${res.resolutionLabel} · ${sizeMb} MB · ${res.fps}fps · ${res.codecSummary}`
      );
    } catch (err) {
      setExportErr(err instanceof Error ? err.message : 'Gagal export MP4.');
    } finally {
      setExporting(false);
    }
  };

  const formatSec = (s: number) => `${s.toFixed(1)}s`;

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Phone 9:16 Stage Frame */}
      <div className="relative w-full max-w-[340px] overflow-hidden rounded-[28px] border-2 border-slate-700/80 bg-black shadow-2xl shadow-black/70">
        <canvas
          ref={canvasRef}
          width={STAGE_BOUNDS.width}
          height={STAGE_BOUNDS.height}
          onClick={togglePlay}
          className="block aspect-[9/16] w-full cursor-pointer"
        />

        {/* Quick Play Overlay Hint when paused */}
        {!isPlaying && !exporting && (
          <button
            type="button"
            onClick={togglePlay}
            className="absolute inset-0 flex items-center justify-center bg-black/15 transition hover:bg-black/25"
            aria-label="Play video preview"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-slate-950 shadow-xl backdrop-blur">
              <Play className="ml-1 h-7 w-7 fill-slate-950" />
            </span>
          </button>
        )}
      </div>

      {/* Transport & Timeline Scrubber */}
      <div className="w-full max-w-[420px] rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlay}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-slate-950 hover:bg-sky-400"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => void startPlayback(0)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:text-white"
            title="Putar ulang dari awal"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <div className="flex-1">
            <input
              type="range"
              min={0}
              max={project.totalDurationSec}
              step={0.03}
              value={Math.min(currentTimeSec, project.totalDurationSec)}
              onChange={(e) => handleScrub(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-sky-400"
            />
            <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
              <span>{formatSec(currentTimeSec)}</span>
              <span>{formatSec(project.totalDurationSec)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSafeZones((v) => !v)}
            className={`flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition ${
              showSafeZones
                ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
            }`}
            title="Tampilkan batas aman TikTok / Shorts / Reels"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Safe</span>
          </button>
        </div>

        {/* Export Controls (30fps / 60fps H.264 MP4) */}
        <div className="mt-3.5 border-t border-slate-800 pt-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
              <Film className="h-4 w-4 text-emerald-400" />
              <span>Export H.264 MP4 (1080×1920)</span>
            </div>
            <div className="flex rounded-lg border border-slate-700 bg-[#07090f] p-0.5">
              {([30, 60] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  disabled={exporting}
                  onClick={() => setExportFps(fps)}
                  className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                    exportFps === fps
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {fps}fps
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportMp4}
            disabled={exporting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            {exporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{exportProg?.label || 'Encoding H.264...'}</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Download MP4 H.264 ({exportFps}fps · Tanpa BGM)</span>
              </>
            )}
          </button>

          {exporting && exportProg && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${exportProg.percent}%` }}
              />
            </div>
          )}

          {readyDownload && (
            <a
              href={readyDownload.url}
              download={readyDownload.filename}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Simpan File MP4 ({readyDownload.sizeMb} MB)</span>
            </a>
          )}

          {exportInfo && (
            <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{exportInfo}</span>
            </div>
          )}

          {exportErr && (
            <div className="mt-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
              {exportErr}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
