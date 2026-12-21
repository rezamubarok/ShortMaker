import { APP_CONFIG } from '../config/appConfig';
import type { SceneSpec, ScriptPlan, SfxCue, SfxType, WordTiming } from '../types/motion';
import { callGeminiGenerateContent } from './geminiClient';

/**
 * Decodes Base64-encoded 16-bit Signed Little-Endian PCM into normalized Float32Array [-1, 1].
 */
export function decodePcm16Base64ToFloat32(base64: string): Float32Array {
  const binary =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const byteLen = binary.length;
  const sampleCount = Math.floor(byteLen / 2);
  const out = new Float32Array(sampleCount);

  for (let i = 0; i < sampleCount; i++) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    let val = (hi << 8) | lo;
    if (val >= 0x8000) val -= 0x10000;
    out[i] = Math.max(-1, Math.min(1, val / 32768));
  }
  return out;
}

/**
 * Trims dead air at the start and end of TTS audio while keeping a crisp natural breath margin.
 */
export function trimLeadingTrailingSilence(
  samples: Float32Array,
  sampleRate: number,
  threshold = 0.009
): Float32Array {
  const len = samples.length;
  if (len === 0) return samples;

  let start = 0;
  while (start < len && Math.abs(samples[start]) < threshold) {
    start++;
  }
  let end = len - 1;
  while (end > start && Math.abs(samples[end]) < threshold) {
    end--;
  }

  const padStart = Math.max(0, start - Math.floor(sampleRate * 0.035));
  const padEnd = Math.min(len, end + Math.floor(sampleRate * 0.11));
  if (padEnd <= padStart) return samples;
  return samples.slice(padStart, padEnd);
}

/**
 * Aligns words to real speech energy inside a segment PCM buffer so Bold Karaoke Captions
 * track spoken syllables & natural pauses instead of drifting evenly.
 */
export function alignWordsToAudioEnvelope(
  text: string,
  samples: Float32Array,
  sampleRate: number,
  segmentStartSec: number,
  segmentDurationSec: number,
  emphasisWords: string[] = []
): WordTiming[] {
  const rawWords = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (rawWords.length === 0) return [];

  const emphasisSet = new Set(
    emphasisWords.map((w) => w.toLowerCase().replace(/[^a-z0-9]/gi, ''))
  );

  // Measure speech activity envelope in 25ms frames
  const frameMs = 0.025;
  const frameLen = Math.max(1, Math.floor(sampleRate * frameMs));
  const frameCount = Math.max(1, Math.floor(samples.length / frameLen));
  const energies = new Float32Array(frameCount);
  let maxEnergy = 0.0001;

  for (let f = 0; f < frameCount; f++) {
    let sumSq = 0;
    const base = f * frameLen;
    const limit = Math.min(samples.length, base + frameLen);
    for (let i = base; i < limit; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, limit - base));
    energies[f] = rms;
    if (rms > maxEnergy) maxEnergy = rms;
  }

  // Find active speech span inside segment
  const voiceThresh = maxEnergy * 0.08;
  let firstActive = 0;
  while (firstActive < frameCount - 1 && energies[firstActive] < voiceThresh) firstActive++;
  let lastActive = frameCount - 1;
  while (lastActive > firstActive && energies[lastActive] < voiceThresh) lastActive--;

  const activeStartRatio = firstActive / frameCount;
  const activeEndRatio = Math.min(1, (lastActive + 1) / frameCount);
  const activeDuration = Math.max(0.25, (activeEndRatio - activeStartRatio) * segmentDurationSec);

  // Weight each word by phonetic length + punctuation pause weight
  const weights = rawWords.map((w) => {
    const clean = w.replace(/[^a-zA-Z0-9\u00C0-\u024F]/g, '');
    const charWeight = Math.max(2, clean.length);
    const hasHardPause = /[.!?]$/.test(w) ? 3.2 : /[,;:]$/.test(w) ? 1.8 : 0;
    const isNumber = /\d/.test(w) ? 2.4 : 0;
    return charWeight + hasHardPause + isNumber;
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const timings: WordTiming[] = [];

  // Build cumulative speech-energy curve inside active span so pauses shift word boundaries naturally
  const spanFrames = Math.max(1, lastActive - firstActive + 1);
  const cumEnergy = new Float32Array(spanFrames + 1);
  for (let i = 0; i < spanFrames; i++) {
    const e = Math.max(0.18, energies[firstActive + i] / maxEnergy);
    cumEnergy[i + 1] = cumEnergy[i] + e;
  }
  const totalCum = cumEnergy[spanFrames] || 1;

  const mapFractionToSec = (frac: number): number => {
    const target = Math.max(0, Math.min(1, frac)) * totalCum;
    let lo = 0;
    let hi = spanFrames;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumEnergy[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const localRatio = lo / spanFrames;
    return segmentStartSec + activeStartRatio * segmentDurationSec + localRatio * activeDuration;
  };

  let acc = 0;
  for (let i = 0; i < rawWords.length; i++) {
    const w = rawWords[i];
    const startFrac = acc / totalWeight;
    acc += weights[i];
    const endFrac = acc / totalWeight;

    const startSec = mapFractionToSec(startFrac);
    const endSec = Math.max(startSec + 0.08, mapFractionToSec(endFrac));
    const cleanKey = w.toLowerCase().replace(/[^a-z0-9]/gi, '');

    timings.push({
      word: w,
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(Math.min(segmentStartSec + segmentDurationSec, endSec).toFixed(3)),
      emphasis: emphasisSet.has(cleanKey) || /\d+%?|\$|Rp/i.test(w),
    });
  }

  return timings;
}

export interface SynthesizedSegmentAudio {
  index: number;
  pcm24k: Float32Array;
  durationSec: number;
  startSec: number;
  endSec: number;
  wordTimings: WordTiming[];
}

async function synthesizeSingleTtsClip(
  text: string,
  voiceName: string,
  styleInstruction: string
): Promise<{ pcm: Float32Array; modelUsed: string }> {
  const promptText = styleInstruction
    ? `${styleInstruction}\n\nSay naturally: ${text}`
    : text;

  const body = {
    contents: [{ role: 'user', parts: [{ text: promptText }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName,
          },
        },
      },
    },
  };

  const { data, modelUsed } = await callGeminiGenerateContent(APP_CONFIG.models.tts, body, {
    maxRetries: 2,
  });

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const audioPart = parts.find((p) => p.inlineData?.data);
  if (!audioPart?.inlineData?.data) {
    throw new Error('Gemini TTS tidak mengembalikan data audio.');
  }

  const rawPcm = decodePcm16Base64ToFloat32(audioPart.inlineData.data);
  const trimmed = trimLeadingTrailingSilence(rawPcm, APP_CONFIG.tts.rawSampleRate);
  return { pcm: trimmed, modelUsed };
}

/**
 * Generates clean synthetic fallback pacing silence (used only if TTS fails for one clip)
 * so timeline & preview never crash.
 */
function createFallbackSilentPcm(words: number, sampleRate: number): Float32Array {
  const estSec = Math.max(2.2, Math.min(6.0, words / 2.6));
  return new Float32Array(Math.floor(estSec * sampleRate));
}

export async function synthesizeAllSegmentsAudio(
  plan: ScriptPlan,
  onProgress?: (completed: number, total: number) => void
): Promise<{
  segments: SynthesizedSegmentAudio[];
  totalDurationSec: number;
  modelUsed: string;
}> {
  const total = plan.segments.length;
  const rawResults: Array<{ pcm: Float32Array; modelUsed: string }> = new Array(total);
  let lastModel: string = APP_CONFIG.models.tts[0];

  // Controlled concurrency (2 at a time) to avoid Gemini TTS rate limits while staying fast
  const concurrency = 2;
  let nextIdx = 0;
  let completed = 0;

  async function worker() {
    while (nextIdx < total) {
      const idx = nextIdx++;
      const seg = plan.segments[idx];
      try {
        const clip = await synthesizeSingleTtsClip(
          seg.narration,
          plan.ttsVoiceName,
          plan.ttsStyleInstruction
        );
        rawResults[idx] = clip;
        lastModel = clip.modelUsed;
      } catch {
        const words = seg.narration.split(/\s+/).filter(Boolean).length;
        rawResults[idx] = {
          pcm: createFallbackSilentPcm(words, APP_CONFIG.tts.rawSampleRate),
          modelUsed: 'fallback-timing',
        };
      }
      completed++;
      onProgress?.(completed, total);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));

  const gapSec = 0.14; // Tight agency-paced breath between scenes
  const segments: SynthesizedSegmentAudio[] = [];
  let cursor = 0;

  for (let i = 0; i < total; i++) {
    const pcm = rawResults[i].pcm;
    const speechDur = pcm.length / APP_CONFIG.tts.rawSampleRate;
    const durationSec = Number(Math.max(1.8, speechDur + gapSec).toFixed(3));
    const startSec = Number(cursor.toFixed(3));
    const endSec = Number((cursor + durationSec).toFixed(3));

    const wordTimings = alignWordsToAudioEnvelope(
      plan.segments[i].narration,
      pcm,
      APP_CONFIG.tts.rawSampleRate,
      startSec,
      speechDur,
      plan.segments[i].emphasisWords
    );

    segments.push({
      index: i,
      pcm24k: pcm,
      durationSec,
      startSec,
      endSec,
      wordTimings,
    });
    cursor = endSec;
  }

  return {
    segments,
    totalDurationSec: Number((cursor + 0.35).toFixed(3)),
    modelUsed: lastModel,
  };
}

/**
 * Schedules a deterministic procedural Motion SFX event inside an OfflineAudioContext (NO BGM!).
 */
function scheduleProceduralSfx(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  timeSec: number,
  type: SfxType,
  gainAmount = 0.35
): void {
  const t = Math.max(0.01, timeSec);
  const g = Math.max(0.05, Math.min(0.7, gainAmount));

  const createNoiseBuffer = (durSec: number) => {
    const len = Math.max(1, Math.floor(ctx.sampleRate * durSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Deterministic pseudo-random noise (seed from timeSec)
    let seed = Math.floor(t * 10000) ^ 0x9e3779b9;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    return buf;
  };

  if (type === 'whoosh') {
    const dur = 0.32;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, t);
    filter.frequency.setValueAtTime(220, t);
    filter.frequency.exponentialRampToValueAtTime(2400, t + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(300, t + dur);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.65, t + dur * 0.4);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter).connect(amp).connect(dest);
    src.start(t);
    src.stop(t + dur + 0.02);
    return;
  }

  if (type === 'pop') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.055);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.11);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.5, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    osc.connect(amp).connect(dest);
    osc.start(t);
    osc.stop(t + 0.13);
    return;
  }

  if (type === 'tick' || type === 'type_click') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = type === 'tick' ? 1650 : 1200;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.4, t + 0.03);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.36, t + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.038);

    osc.connect(amp).connect(dest);
    osc.start(t);
    osc.stop(t + 0.045);
    return;
  }

  if (type === 'impact') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.28);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.85, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

    osc.connect(amp).connect(dest);
    osc.start(t);
    osc.stop(t + 0.34);
    return;
  }

  if (type === 'marker') {
    const dur = 0.24;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, t);
    filter.Q.setValueAtTime(3.2, t);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.35, t + 0.04);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter).connect(amp).connect(dest);
    src.start(t);
    src.stop(t + dur + 0.02);
    return;
  }

  if (type === 'riser') {
    const dur = 0.45;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + dur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.exponentialRampToValueAtTime(3400, t + dur);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.25, t + dur * 0.85);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter).connect(amp).connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    return;
  }

  if (type === 'shutter') {
    const dur = 0.09;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(dur);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1800, t);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(g * 0.48, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(hp).connect(amp).connect(dest);
    src.start(t);
    src.stop(t + dur + 0.01);
    return;
  }

  // chime
  const freqs = [880, 1318.5];
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t + idx * 0.05);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t + idx * 0.05);
    amp.gain.linearRampToValueAtTime(g * 0.28, t + idx * 0.05 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.05 + 0.34);
    osc.connect(amp).connect(dest);
    osc.start(t + idx * 0.05);
    osc.stop(t + idx * 0.05 + 0.36);
  });
}

/**
 * Renders the final 48kHz stereo broadcast mix (Voiceover + Beat-Synced Procedural Motion SFX, NO BGM)
 * using OfflineAudioContext so Preview and WebCodecs H.264/AAC Export share the exact same AudioBuffer.
 */
export async function renderFinalAudioMix(
  scenes: SceneSpec[],
  segmentPcm24k: Float32Array[],
  totalDurationSec: number
): Promise<AudioBuffer> {
  const sampleRate = APP_CONFIG.tts.outputSampleRate;
  const totalFrames = Math.max(sampleRate, Math.ceil(totalDurationSec * sampleRate));

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  const ctx = new OfflineCtx(2, totalFrames, sampleRate);

  // Master broadcast dynamics compressor (crisp, loud TikTok/Shorts vocal presence)
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-16, 0);
  compressor.knee.setValueAtTime(14, 0);
  compressor.ratio.setValueAtTime(3.2, 0);
  compressor.attack.setValueAtTime(0.005, 0);
  compressor.release.setValueAtTime(0.14, 0);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(1.08, 0);

  compressor.connect(masterGain).connect(ctx.destination);

  // Presence EQ for crisp voice intelligibility
  const voiceHighpass = ctx.createBiquadFilter();
  voiceHighpass.type = 'highpass';
  voiceHighpass.frequency.setValueAtTime(85, 0);

  const voicePresence = ctx.createBiquadFilter();
  voicePresence.type = 'peaking';
  voicePresence.frequency.setValueAtTime(3200, 0);
  voicePresence.Q.setValueAtTime(1.1, 0);
  voicePresence.gain.setValueAtTime(2.4, 0);

  voiceHighpass.connect(voicePresence).connect(compressor);

  // 1. Place each TTS segment at its exact startSec
  scenes.forEach((scene, idx) => {
    const pcm = segmentPcm24k[idx];
    if (!pcm || pcm.length === 0) return;
    const clipBuf = ctx.createBuffer(1, pcm.length, APP_CONFIG.tts.rawSampleRate);
    clipBuf.copyToChannel(new Float32Array(pcm), 0);

    const src = ctx.createBufferSource();
    src.buffer = clipBuf;
    src.connect(voiceHighpass);
    src.start(scene.startSec);
  });

  // 2. Schedule transition whooshes & per-scene procedural Motion SFX cues
  const sfxBus = ctx.createGain();
  sfxBus.gain.setValueAtTime(0.85, 0);
  sfxBus.connect(compressor);

  scenes.forEach((scene, idx) => {
    // Transition SFX at scene entry (except very first frame 0)
    if (idx > 0) {
      const transSfx: SfxType =
        scene.transitionIn === 'hard_punch'
          ? 'impact'
          : scene.transitionIn === 'split_shutter'
            ? 'shutter'
            : 'whoosh';
      scheduleProceduralSfx(ctx, sfxBus, Math.max(0.02, scene.startSec - 0.14), transSfx, 0.38);
    } else {
      scheduleProceduralSfx(ctx, sfxBus, 0.03, 'impact', 0.34);
    }

    const cues: SfxCue[] = Array.isArray(scene.sfxCues) ? scene.sfxCues : [];
    cues.forEach((cue) => {
      const cueTime = scene.startSec + Math.max(0, Math.min(0.92, cue.offsetRatio)) * scene.durationSec;
      scheduleProceduralSfx(ctx, sfxBus, cueTime, cue.type, cue.gain ?? 0.32);
    });
  });

  return await ctx.startRendering();
}
