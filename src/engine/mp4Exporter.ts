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
  codecSummary: string;
  engineUsed: 'webcodecs' | 'mediarecorder';
}

function slugifyFilename(title: string, fps: ExportFps): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `shortmaker-${slug || 'motion'}-${fps}fps.mp4`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probeVideoConfig(width: number, height: number, fps: number, bitrate: number) {
  if (typeof VideoEncoder === 'undefined') return null;
  // High Profile 5.0 -> Main Profile 5.0 -> Main 4.2 -> Baseline 4.2
  const codecs = ['avc1.640032', 'avc1.4d4032', 'avc1.4d402a', 'avc1.42002a'];
  for (const codec of codecs) {
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'] as const) {
      const config: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: 'avc' },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(config);
        if (support.supported) {
          return { config, codec };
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

async function exportViaMediaRecorderFallback(
  project: ShortMakerProject,
  assets: AssetCache,
  fps: ExportFps,
  onProgress?: (p: Mp4ExportProgress) => void
): Promise<Mp4ExportResult> {
  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm',
  ];
  const chosenMime =
    mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
    '';

  const canvas = document.createElement('canvas');
  canvas.width = STAGE_BOUNDS.width;
  canvas.height = STAGE_BOUNDS.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Gagal membuat canvas export.');

  const videoStream = canvas.captureStream(fps);
  const combinedTracks = [...videoStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  if (project.audioBuffer) {
    audioCtx = new AudioContext({ sampleRate: project.audioBuffer.sampleRate });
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
    videoBitsPerSecond: fps === 60 ? APP_CONFIG.video.bitrate60 : APP_CONFIG.video.bitrate30,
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
    renderProjectFrame(ctx, project, tSec, assets);
    const pct = Math.min(96, Math.round((elapsedMs / durMs) * 95));
    onProgress?.({
      phase: 'encoding_video',
      percent: pct,
      label: `Merekam fallback real-time ${pct}%...`,
    });
    if (elapsedMs >= durMs) break;
    await sleep(Math.max(8, Math.floor(1000 / fps)));
  }

  recorder.stop();
  const blob = await donePromise;
  if (audioCtx) {
    await audioCtx.close().catch(() => undefined);
  }

  return {
    blob,
    filename: slugifyFilename(project.title, fps),
    sizeBytes: blob.size,
    durationSec: project.totalDurationSec,
    fps,
    codecSummary: chosenMime || 'MediaRecorder',
    engineUsed: 'mediarecorder',
  };
}

/**
 * Pure-browser deterministic H.264 + AAC `.mp4` exporter using WebCodecs + mp4-muxer
 * (zero SharedArrayBuffer required -> works natively inside Gemini Canvas iframe!).
 */
export async function exportProjectToMp4(
  project: ShortMakerProject,
  assets: AssetCache,
  fps: ExportFps = 30,
  onProgress?: (p: Mp4ExportProgress) => void
): Promise<Mp4ExportResult> {
  onProgress?.({
    phase: 'preparing',
    percent: 2,
    label: `Memeriksa hardware encoder H.264 (${fps}fps)...`,
  });

  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready.catch(() => undefined);
  }

  const width = STAGE_BOUNDS.width;
  const height = STAGE_BOUNDS.height;
  const videoBitrate = fps === 60 ? APP_CONFIG.video.bitrate60 : APP_CONFIG.video.bitrate30;

  const videoSupport = await probeVideoConfig(width, height, fps, videoBitrate);
  const audioBuf = project.audioBuffer;
  const audioSupport = audioBuf
    ? await probeAudioConfig(
        audioBuf.sampleRate,
        audioBuf.numberOfChannels,
        APP_CONFIG.video.audioBitrate
      )
    : null;

  if (!videoSupport) {
    return exportViaMediaRecorderFallback(project, assets, fps, onProgress);
  }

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
  videoEncoder.configure(videoSupport.config);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  const totalFrames = Math.max(1, Math.ceil(project.totalDurationSec * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let i = 0; i < totalFrames; i++) {
    if (encodeError) throw encodeError;

    const timeSec = i / fps;
    renderProjectFrame(ctx, project, timeSec, assets);

    const frame = new VideoFrame(canvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });

    const isKeyFrame = i % (fps * 2) === 0;
    videoEncoder.encode(frame, { keyFrame: isKeyFrame });
    frame.close();

    // Backpressure guard so memory stays flat even on 60fps Deep videos!
    if (videoEncoder.encodeQueueSize > 8) {
      await sleep(6);
    }

    if (i % Math.max(4, Math.floor(fps / 4)) === 0 || i === totalFrames - 1) {
      const pct = 5 + Math.round(((i + 1) / totalFrames) * 78);
      onProgress?.({
        phase: 'encoding_video',
        percent: pct,
        label: `Encoding H.264 frame ${i + 1}/${totalFrames} (${fps}fps)...`,
      });
      await sleep(0); // keep UI responsive
    }
  }

  await videoEncoder.flush();
  videoEncoder.close();

  // Encode stereo AudioBuffer (VO + Procedural Motion SFX) to AAC
  if (audioSupport && audioBuf) {
    onProgress?.({
      phase: 'encoding_audio',
      percent: 86,
      label: 'Encoding audio AAC 48kHz stereo...',
    });

    let audioErr: Error | null = null;
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        audioErr = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure(audioSupport.config);

    const channels = audioBuf.numberOfChannels;
    const totalSamples = audioBuf.length;
    const chunkFrames = 4096;

    for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
      if (audioErr) throw audioErr;
      const count = Math.min(chunkFrames, totalSamples - offset);
      // Planar f32 layout: [ch0 samples..., ch1 samples...]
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

      audioEncoder.encode(audioData);
      audioData.close();
    }

    await audioEncoder.flush();
    audioEncoder.close();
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
    label: 'Selesai! Video MP4 H.264 siap diunduh.',
  });

  return {
    blob,
    filename: slugifyFilename(project.title, fps),
    sizeBytes: blob.size,
    durationSec: project.totalDurationSec,
    fps,
    codecSummary: `${videoSupport.codec} + ${audioSupport ? audioSupport.codec : 'no-audio'}`,
    engineUsed: 'webcodecs',
  };
}
