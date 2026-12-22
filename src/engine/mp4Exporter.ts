import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { APP_CONFIG, STAGE_BOUNDS } from '../config/appConfig';
import type { AssetCache, ExportFps, ShortMakerProject } from '../types/motion';
import { renderProjectFrame } from './masterRenderer';

export interface Mp4ExportProgress {
  phase: 'preparing' | 'encoding_video' | 'encoding_audio' | 'finalizing';
  percent: number;
  label: string;
}

export interface Mp4ExportResult {
  blob: Blob;
  filename: string;
  sizeBytes: number;
  durationSec: number;
  fps: ExportFps;
  resolutionLabel: string;
  codecSummary: string;
  engineUsed: 'webcodecs' | 'webcodecs-safe' | 'mediarecorder';
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || ''
  );
}

function slugifyFilename(title: string, fps: ExportFps, width: number): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 34);
  const resTag = width >= 1080 ? '1080p' : '720p';
  return `shortmaker-${slug || 'motion'}-${resTag}-${fps}fps.mp4`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForQueueDrain(
  getSize: () => number,
  getError: () => Error | null,
  getState: () => string,
  maxQueue: number
): Promise<void> {
  let spins = 0;
  while (getSize() >= maxQueue) {
    const err = getError();
    if (err) throw err;
    if (getState() !== 'configured') {
      throw new Error('Encoder terhenti di tengah proses (hardware resource reclaimed).');
    }
    await sleep(12);
    spins++;
    if (spins > 1200) {
      throw new Error('Encoder timeout saat mengosongkan antrean frame.');
    }
  }
}

async function probeVideoConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  preferSoftwareOnly: boolean,
  isMobile: boolean
) {
  if (typeof VideoEncoder === 'undefined') return null;

  // Mobile hardware encoders are far more stable on Main/Baseline 4.1-4.2 than High Profile 5.0
  const codecs =
    width <= 720
      ? ['avc1.4d401f', 'avc1.42001f', 'avc1.4d402a', 'avc1.42002a']
      : isMobile
        ? ['avc1.4d402a', 'avc1.42002a', 'avc1.4d4032', 'avc1.640032']
        : ['avc1.4d4032', 'avc1.640032', 'avc1.4d402a', 'avc1.42002a'];

  const accelModes: Array<'prefer-hardware' | 'prefer-software' | 'no-preference'> =
    preferSoftwareOnly
      ? ['prefer-software', 'no-preference']
      : isMobile
        ? ['no-preference', 'prefer-hardware', 'prefer-software']
        : ['prefer-hardware', 'no-preference', 'prefer-software'];

  for (const hardwareAcceleration of accelModes) {
    for (const codec of codecs) {
      const config: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        bitrateMode: 'variable',
        avc: { format: 'avc' },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(config);
        if (support.supported) {
          return { config, codec, hardwareAcceleration };
        }
      } catch {
        // try next
      }
    }
  }
  return null;
}

async function probeAudioConfig(sampleRate: number, numberOfChannels: number, bitrate: number) {
  if (typeof AudioEncoder === 'undefined') return null;
  const candidates: Array<{ codec: string; muxerCodec: 'aac' | 'opus' }> = [
    { codec: 'mp4a.40.2', muxerCodec: 'aac' },
    { codec: 'opus', muxerCodec: 'opus' },
  ];

  for (const cand of candidates) {
    const config: AudioEncoderConfig = {
      codec: cand.codec,
      sampleRate,
      numberOfChannels,
      bitrate,
    };
    try {
      const support = await AudioEncoder.isConfigSupported(config);
      if (support.supported) {
        return { config, codec: cand.codec, muxerCodec: cand.muxerCodec };
      }
    } catch {
      // try next
    }
  }
  return null;
}

async function runWebCodecsPass(
  project: ShortMakerProject,
  assets: AssetCache,
  options: {
    width: number;
    height: number;
    fps: ExportFps;
    bitrate: number;
    preferSoftwareOnly: boolean;
    isMobile: boolean;
    engineLabel: 'webcodecs' | 'webcodecs-safe';
    onProgress?: (p: Mp4ExportProgress) => void;
  }
): Promise<Mp4ExportResult> {
  const { width, height, fps, bitrate, preferSoftwareOnly, isMobile, engineLabel, onProgress } = options;

  const videoSupport = await probeVideoConfig(
    width,
    height,
    fps,
    bitrate,
    preferSoftwareOnly,
    isMobile
  );
  if (!videoSupport) {
    throw new Error('Konfigurasi VideoEncoder H.264 tidak didukung di mode ini.');
  }

  const audioBuf = project.audioBuffer;
  const audioSupport = audioBuf
    ? await probeAudioConfig(
        audioBuf.sampleRate,
        audioBuf.numberOfChannels,
        Math.min(128_000, APP_CONFIG.video.audioBitrate)
      )
    : null;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    fastStart: 'in-memory',
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps,
    },
    ...(audioSupport && audioBuf
      ? {
          audio: {
            codec: audioSupport.muxerCodec,
            sampleRate: audioBuf.sampleRate,
            numberOfChannels: audioBuf.numberOfChannels,
          },
        }
      : {}),
  });

  let encodeError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  let audioEncoder: AudioEncoder | null = null;

  try {
    videoEncoder.configure(videoSupport.config);

    // Always render logical 1080x1920 cleanly, scaled down smoothly if exporting 720x1280 safe mode!
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

    const scaleX = width / STAGE_BOUNDS.width;
    const scaleY = height / STAGE_BOUNDS.height;

    const totalFrames = Math.max(1, Math.ceil(project.totalDurationSec * fps));
    const frameDurationUs = Math.round(1_000_000 / fps);
    // Strict queue cap prevents mobile GPU MediaCodec / VideoToolbox OOM crash mid-render!
    const maxVideoQueue = isMobile ? 2 : 5;

    for (let i = 0; i < totalFrames; i++) {
      if (encodeError) throw encodeError;
      if (videoEncoder.state !== 'configured') {
        throw new Error('VideoEncoder tertutup sebelum selesai.');
      }

      // TRUE backpressure wait BEFORE allocating next VideoFrame
      await waitForQueueDrain(
        () => videoEncoder.encodeQueueSize,
        () => encodeError,
        () => videoEncoder.state,
        maxVideoQueue
      );

      ctx.save();
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      renderProjectFrame(ctx, project, i / fps, assets);
      ctx.restore();

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });

      try {
        const isKeyFrame = i % (fps * 2) === 0;
        videoEncoder.encode(frame, { keyFrame: isKeyFrame });
      } finally {
        frame.close();
      }

      if (i % Math.max(3, Math.floor(fps / 5)) === 0 || i === totalFrames - 1) {
        const pct = 5 + Math.round(((i + 1) / totalFrames) * 78);
        const resTag = width >= 1080 ? '1080p' : '720p';
        onProgress?.({
          phase: 'encoding_video',
          percent: pct,
          label: `Encoding H.264 ${resTag} frame ${i + 1}/${totalFrames} (${fps}fps)...`,
        });
        await sleep(isMobile ? 4 : 0);
      }
    }

    await videoEncoder.flush();
    if (encodeError) throw encodeError;
    videoEncoder.close();

    // Encode stereo AudioBuffer in exact 1024-sample native AAC frames with queue backpressure!
    if (audioSupport && audioBuf) {
      onProgress?.({
        phase: 'encoding_audio',
        percent: 86,
        label: 'Encoding audio AAC 48kHz stereo...',
      });

      let audioErr: Error | null = null;
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          audioErr = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure(audioSupport.config);

      const channels = audioBuf.numberOfChannels;
      const totalSamples = audioBuf.length;
      const chunkFrames = 1024; // Exact native AAC frame size (rock-solid on Android/iOS!)

      for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
        if (audioErr) throw audioErr;
        await waitForQueueDrain(
          () => audioEncoder!.encodeQueueSize,
          () => audioErr,
          () => audioEncoder!.state,
          4
        );

        const count = Math.min(chunkFrames, totalSamples - offset);
        const planar = new Float32Array(count * channels);
        for (let ch = 0; ch < channels; ch++) {
          const srcCh = audioBuf.getChannelData(ch);
          planar.set(srcCh.subarray(offset, offset + count), ch * count);
        }

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: audioBuf.sampleRate,
          numberOfFrames: count,
          numberOfChannels: channels,
          timestamp: Math.round((offset / audioBuf.sampleRate) * 1_000_000),
          data: planar,
        });

        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
      }

      await audioEncoder.flush();
      if (audioErr) throw audioErr;
      audioEncoder.close();
      audioEncoder = null;
    }

    onProgress?.({
      phase: 'finalizing',
      percent: 96,
      label: 'Menyusun container MP4 (fastStart)...',
    });

    muxer.finalize();
    const blob = new Blob([target.buffer], { type: 'video/mp4' });

    onProgress?.({
      phase: 'finalizing',
      percent: 100,
      label: 'Selesai! Video MP4 H.264 siap disimpan.',
    });

    return {
      blob,
      filename: slugifyFilename(project.title, fps, width),
      sizeBytes: blob.size,
      durationSec: project.totalDurationSec,
      fps,
      resolutionLabel: `${width}×${height}`,
      codecSummary: `${videoSupport.codec} + ${audioSupport ? audioSupport.codec : 'no-audio'}`,
      engineUsed: engineLabel,
    };
  } catch (err) {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // ignore
    }
    throw err;
  }
}

async function exportViaMediaRecorderFallback(
  project: ShortMakerProject,
  assets: AssetCache,
  fps: ExportFps,
  isMobile: boolean,
  onProgress?: (p: Mp4ExportProgress) => void
): Promise<Mp4ExportResult> {
  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const chosenMime =
    mimeCandidates.find(
      (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)
    ) || '';

  const width = isMobile ? 720 : STAGE_BOUNDS.width;
  const height = isMobile ? 1280 : STAGE_BOUNDS.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Gagal membuat canvas export.');

  const scaleX = width / STAGE_BOUNDS.width;
  const scaleY = height / STAGE_BOUNDS.height;

  const safeFps: ExportFps = isMobile ? 30 : fps;
  const videoStream = canvas.captureStream(safeFps);
  const combinedTracks = [...videoStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  if (project.audioBuffer) {
    audioCtx = new AudioContext({ sampleRate: project.audioBuffer.sampleRate });
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => undefined);
    }
    const dest = audioCtx.createMediaStreamDestination();
    const src = audioCtx.createBufferSource();
    src.buffer = project.audioBuffer;
    src.connect(dest);
    src.start(0);
    combinedTracks.push(...dest.stream.getAudioTracks());
  }

  const stream = new MediaStream(combinedTracks);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    ...(chosenMime ? { mimeType: chosenMime } : {}),
    videoBitsPerSecond: isMobile ? 3_500_000 : APP_CONFIG.video.bitrate30,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime || 'video/mp4' }));
    recorder.onerror = (ev) => reject(ev);
  });

  recorder.start(250);
  const startWall = performance.now();
  const durMs = project.totalDurationSec * 1000;

  while (true) {
    const elapsedMs = performance.now() - startWall;
    const tSec = Math.min(project.totalDurationSec, elapsedMs / 1000);
    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    renderProjectFrame(ctx, project, tSec, assets);
    ctx.restore();

    const pct = Math.min(96, Math.round((elapsedMs / durMs) * 95));
    onProgress?.({
      phase: 'encoding_video',
      percent: pct,
      label: `Mode cadangan real-time ${pct}%...`,
    });
    if (elapsedMs >= durMs) break;
    await sleep(Math.max(12, Math.floor(1000 / safeFps)));
  }

  recorder.stop();
  const blob = await donePromise;
  if (audioCtx) {
    await audioCtx.close().catch(() => undefined);
  }

  return {
    blob,
    filename: slugifyFilename(project.title, safeFps, width),
    sizeBytes: blob.size,
    durationSec: project.totalDurationSec,
    fps: safeFps,
    resolutionLabel: `${width}×${height}`,
    codecSummary: chosenMime || 'MediaRecorder',
    engineUsed: 'mediarecorder',
  };
}

/**
 * Bulletproof 3-tier self-healing browser MP4 exporter (Desktop + Mobile Android/iOS):
 * - Tier 1: Full 1080×1920 WebCodecs H.264 + AAC with strict queue backpressure drain
 * - Tier 2: Auto-heal 720×1280 Safe H.264 (30fps) if mobile hardware encoder fails mid-render
 * - Tier 3: MediaRecorder real-time fallback if WebCodecs is unavailable
 */
export async function exportProjectToMp4(
  project: ShortMakerProject,
  assets: AssetCache,
  fps: ExportFps = 30,
  onProgress?: (p: Mp4ExportProgress) => void
): Promise<Mp4ExportResult> {
  const mobile = isMobileDevice();

  onProgress?.({
    phase: 'preparing',
    percent: 2,
    label: mobile
      ? `Menyiapkan encoder H.264 mode HP (${fps}fps)...`
      : `Memeriksa hardware encoder H.264 (${fps}fps)...`,
  });

  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready.catch(() => undefined);
  }

  const tier1Bitrate = mobile
    ? fps === 60
      ? 6_500_000
      : 4_800_000
    : fps === 60
      ? APP_CONFIG.video.bitrate60
      : APP_CONFIG.video.bitrate30;

  // Tier 1: Full 1080×1920 H.264 WebCodecs
  try {
    return await runWebCodecsPass(project, assets, {
      width: STAGE_BOUNDS.width,
      height: STAGE_BOUNDS.height,
      fps,
      bitrate: tier1Bitrate,
      preferSoftwareOnly: false,
      isMobile: mobile,
      engineLabel: 'webcodecs',
      onProgress,
    });
  } catch (tier1Err) {
    console.warn('[ShortMaker Export] Tier 1 1080p gagal, auto-heal ke Tier 2 720p:', tier1Err);
  }

  // Tier 2: Self-Healing Safe Mode (720×1280 @ 30fps, software/safe profile — bulletproof on mobile!)
  onProgress?.({
    phase: 'preparing',
    percent: 4,
    label: 'Encoder HP padat — otomatis beralih ke mode stabil 720p H.264...',
  });
  await sleep(120);

  try {
    return await runWebCodecsPass(project, assets, {
      width: 720,
      height: 1280,
      fps: 30,
      bitrate: 3_400_000,
      preferSoftwareOnly: true,
      isMobile: mobile,
      engineLabel: 'webcodecs-safe',
      onProgress,
    });
  } catch (tier2Err) {
    console.warn('[ShortMaker Export] Tier 2 720p gagal, beralih ke MediaRecorder:', tier2Err);
  }

  // Tier 3: MediaRecorder Fallback
  onProgress?.({
    phase: 'preparing',
    percent: 5,
    label: 'Beralih ke mode perekaman cadangan...',
  });
  return exportViaMediaRecorderFallback(project, assets, fps, mobile, onProgress);
}
