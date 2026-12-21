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
  const padEnd = Math.min(len, end + Math.floor(sampleRate * 0.14));
  if (padEnd <= padStart) return samples;
  return samples.slice(padStart, padEnd);
}

/**
 * Computes RMS energy envelope at 20ms frame resolution.
 */
function computeRmsEnvelope(samples: Float32Array, sampleRate: number, frameSec = 0.02) {
  const frameLen = Math.max(1, Math.floor(sampleRate * frameSec));
  const frameCount = Math.max(1, Math.floor(samples.length / frameLen));
  const rms = new Float32Array(frameCount);
  let maxRms = 0.0001;

  for (let f = 0; f < frameCount; f++) {
    let sumSq = 0;
    const base = f * frameLen;
    const limit = Math.min(samples.length, base + frameLen);
    for (let i = base; i < limit; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    const val = Math.sqrt(sumSq / Math.max(1, limit - base));
    rms[f] = val;
    if (val > maxRms) maxRms = val;
  }

  return { rms, maxRms, frameLen, frameSec, frameCount };
}

function estimatePhoneticWeight(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 4;
  return words.reduce((acc, w) => {
    const clean = w.replace(/[^a-zA-Z0-9\u00C0-\u024F]/g, '');
    const charW = Math.max(2.2, clean.length);
    const pauseW = /[.!?]$/.test(w) ? 3.5 : /[,;:]$/.test(w) ? 1.8 : 0;
    const numW = /\d/.test(w) ? 2.5 : 0;
    return acc + charW + pauseW + numW;
  }, 0);
}

/**
 * Aligns words to real speech energy inside a segment PCM slice so Bold Karaoke Captions
 * track spoken syllables & natural pauses accurately.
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

  const { rms: energies, maxRms: maxEnergy, frameCount } = computeRmsEnvelope(
    samples,
    sampleRate,
    0.025
  );

  const voiceThresh = maxEnergy * 0.08;
  let firstActive = 0;
  while (firstActive < frameCount - 1 && energies[firstActive] < voiceThresh) firstActive++;
  let lastActive = frameCount - 1;
  while (lastActive > firstActive && energies[lastActive] < voiceThresh) lastActive--;

  const activeStartRatio = firstActive / frameCount;
  const activeEndRatio = Math.min(1, (lastActive + 1) / frameCount);
  const activeDuration = Math.max(0.25, (activeEndRatio - activeStartRatio) * segmentDurationSec);

  const weights = rawWords.map((w) => {
    const clean = w.replace(/[^a-zA-Z0-9\u00C0-\u024F]/g, '');
    const charWeight = Math.max(2, clean.length);
    const hasHardPause = /[.!?]$/.test(w) ? 3.2 : /[,;:]$/.test(w) ? 1.8 : 0;
    const isNumber = /\d/.test(w) ? 2.4 : 0;
    return charWeight + hasHardPause + isNumber;
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const timings: WordTiming[] = [];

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

/**
 * Splits a SINGLE unified full-video TTS waveform cleanly across all script segments by
 * snapping each expected phonetic boundary to the nearest natural sentence pause valley!
 * Guarantees 100% consistent voice timbre/pitch from start to end with tight visual sync.
 */
export function splitUnifiedPcmIntoSegments(
  fullPcm24k: Float32Array,
  plan: ScriptPlan
): SynthesizedSegmentAudio[] {
  const sampleRate = APP_CONFIG.tts.rawSampleRate;
  const totalSec = fullPcm24k.length / sampleRate;
  const n = plan.segments.length;
  const { rms, maxRms, frameSec, frameCount } = computeRmsEnvelope(fullPcm24k, sampleRate, 0.02);

  // Estimate expected cumulative phonetic fractions
  const segWeights = plan.segments.map((s) => estimatePhoneticWeight(s.narration));
  const totalWeight = segWeights.reduce((a, b) => a + b, 0) || 1;

  const boundarySamples: number[] = [0];
  let cumW = 0;

  for (let i = 0; i < n - 1; i++) {
    cumW += segWeights[i];
    const expectedSec = (cumW / totalWeight) * totalSec;
    const prevSec = boundarySamples[i] / sampleRate;
    const remainingSegs = n - 1 - i;

    // Search window around expected sentence boundary (+/- 28% of average segment duration)
    const avgSegSec = totalSec / n;
    const searchHalf = Math.min(1.6, Math.max(0.55, avgSegSec * 0.32));
    const minAllowedSec = Math.max(prevSec + 1.0, expectedSec - searchHalf);
    const maxAllowedSec = Math.min(totalSec - remainingSegs * 0.9, expectedSec + searchHalf);

    const startFrame = Math.max(1, Math.floor(minAllowedSec / frameSec));
    const endFrame = Math.min(frameCount - 2, Math.ceil(maxAllowedSec / frameSec));

    let bestFrame = Math.round(expectedSec / frameSec);
    let bestScore = Infinity;

    for (let f = startFrame; f <= endFrame; f++) {
      // Average RMS over a 60ms window (3 frames) to prefer true breath/sentence pauses over micro-consonant dips
      const localEnergy = (rms[f - 1] + rms[f] + rms[f + 1]) / (3 * maxRms);
      const distPenalty = Math.abs(f * frameSec - expectedSec) / Math.max(0.4, searchHalf);
      // Strongly prefer genuine silence valleys while staying close to phonetic expectation
      const score = localEnergy * 2.2 + distPenalty * 0.32;
      if (score < bestScore) {
        bestScore = score;
        bestFrame = f;
      }
    }

    const snappedSample = Math.max(
      boundarySamples[i] + Math.floor(sampleRate * 0.8),
      Math.min(fullPcm24k.length - Math.floor(sampleRate * 0.8), Math.round(bestFrame * frameSec * sampleRate))
    );
    boundarySamples.push(snappedSample);
  }
  boundarySamples.push(fullPcm24k.length);

  const segments: SynthesizedSegmentAudio[] = [];
  for (let i = 0; i < n; i++) {
    const s0 = boundarySamples[i];
    const s1 = boundarySamples[i + 1];
    const slice = fullPcm24k.slice(s0, s1);
    const startSec = Number((s0 / sampleRate).toFixed(3));
    const endSec = Number((s1 / sampleRate).toFixed(3));
    const durationSec = Number(Math.max(0.8, endSec - startSec).toFixed(3));

    const wordTimings = alignWordsToAudioEnvelope(
      plan.segments[i].narration,
      slice,
      sampleRate,
      startSec,
      durationSec,
      plan.segments[i].emphasisWords
    );

    segments.push({
      index: i,
      pcm24k: slice,
      durationSec,
      startSec,
      endSec,
      wordTimings,
    });
  }

  return segments;
}

/**
 * Calls Gemini TTS ONCE for the entire video script so the narrator voice, pitch,
 * microphone tone, and energy stay 100% consistent across every single scene!
 */
async function synthesizeUnifiedTtsNarration(
  plan: ScriptPlan
): Promise<{ fullPcm: Float32Array; modelUsed: string }> {
  const joinedScript = plan.segments
    .map((seg) => {
      const clean = seg.narration.trim();
      return /[.!?]$/.test(clean) ? clean : `${clean}.`;
    })
    .join('\n\n');

  const voiceGuidance =
    plan.language === 'id'
      ? `Bacakan seluruh naskah video pendek berikut dengan SATU suara narator yang 100% konsisten, stabil, artikulasi sangat jelas, ritme energik alami ala kreator edukasi modern, dengan jeda napas singkat antar paragraf. Gaya: ${plan.ttsStyleInstruction}`
      : `Read this entire short-form video script in ONE 100% consistent narrator voice, steady pitch and studio microphone tone, crisp natural modern creator pacing, with a brief clean breath between paragraphs. Style: ${plan.ttsStyleInstruction}`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [{ text: `${voiceGuidance}\n\n---\n${joinedScript}` }],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: plan.ttsVoiceName,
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
  return { fullPcm: trimmed, modelUsed };
}

function createFallbackFullPcm(plan: ScriptPlan): Float32Array {
  const words = plan.segments.reduce(
    (sum, s) => sum + s.narration.split(/\s+/).filter(Boolean).length,
    0
  );
  const estSec = Math.max(12, Math.min(58, words / 2.65));
  return new Float32Array(Math.floor(estSec * APP_CONFIG.tts.rawSampleRate));
}

export async function synthesizeAllSegmentsAudio(
  plan: ScriptPlan,
  onProgress?: (completed: number, total: number) => void
): Promise<{
  segments: SynthesizedSegmentAudio[];
  unifiedPcm24k: Float32Array;
  totalDurationSec: number;
  modelUsed: string;
}> {
  const total = plan.segments.length;
  onProgress?.(0, total);

  let fullPcm: Float32Array;
  let modelUsed: string;

  try {
    const res = await synthesizeUnifiedTtsNarration(plan);
    fullPcm = res.fullPcm;
    modelUsed = res.modelUsed;
  } catch {
    fullPcm = createFallbackFullPcm(plan);
    modelUsed = 'fallback-timing';
  }

  const segments = splitUnifiedPcmIntoSegments(fullPcm, plan);
  onProgress?.(total, total);

  const lastEnd = segments.length > 0 ? segments[segments.length - 1].endSec : 15;
  return {
    segments,
    unifiedPcm24k: fullPcm,
    totalDurationSec: Number((lastEnd + 0.35).toFixed(3)),
    modelUsed,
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
  gainAmount = 0.32
): void {
  const t = Math.max(0.01, timeSec);
  const g = Math.max(0.05, Math.min(0.65, gainAmount));

  const createNoiseBuffer = (durSec: number) => {
    const len = Math.max(1, Math.floor(ctx.sampleRate * durSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = Math.floor(t * 10000) ^ 0x9e3779b9;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    return buf;
  };

  if (type === 'whoosh') {
    const dur = 0.28;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.0, t);
    filter.frequency.setValueAtTime(240, t);
    filter.frequency.exponentialRampToValueAtTime(2200, t + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(280, t + dur);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.52, t + dur * 0.4);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter).connect(amp).connect(dest);
    src.start(t);
    src.stop(t + dur + 0.02);
    return;
  }

  if (type === 'pop') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(780, t + 0.05);
    osc.frequency.exponentialRampToValueAtTime(440, t + 0.1);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.42, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    osc.connect(amp).connect(dest);
    osc.start(t);
    osc.stop(t + 0.12);
    return;
  }

  if (type === 'tick' || type === 'type_click') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = type === 'tick' ? 1700 : 1250;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.4, t + 0.028);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.3, t + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

    osc.connect(amp).connect(dest);
    osc.start(t);
    osc.stop(t + 0.04);
    return;
  }

  if (type === 'impact') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.25);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.72, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    osc.connect(amp).connect(dest);
    osc.start(t);
    osc.stop(t + 0.3);
    return;
  }

  if (type === 'marker') {
    const dur = 0.22;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850, t);
    filter.Q.setValueAtTime(3.0, t);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.3, t + 0.04);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter).connect(amp).connect(dest);
    src.start(t);
    src.stop(t + dur + 0.02);
    return;
  }

  if (type === 'riser') {
    const dur = 0.42;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(840, t + dur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.exponentialRampToValueAtTime(3200, t + dur);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(g * 0.22, t + dur * 0.85);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter).connect(amp).connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    return;
  }

  if (type === 'shutter') {
    const dur = 0.08;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(dur);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1800, t);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(g * 0.4, t);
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
    amp.gain.linearRampToValueAtTime(g * 0.24, t + idx * 0.05 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.05 + 0.32);
    osc.connect(amp).connect(dest);
    osc.start(t + idx * 0.05);
    osc.stop(t + idx * 0.05 + 0.34);
  });
}

/**
 * Renders the final 48kHz stereo broadcast mix from the SINGLE continuous voiceover PCM
 * + beat-synced procedural Motion SFX (ZERO BGM, ZERO seam clicks between scenes!).
 */
export async function renderFinalAudioMix(
  scenes: SceneSpec[],
  unifiedOrSegmentPcm24k: Float32Array | Float32Array[],
  totalDurationSec: number
): Promise<AudioBuffer> {
  const sampleRate = APP_CONFIG.tts.outputSampleRate;
  const totalFrames = Math.max(sampleRate, Math.ceil(totalDurationSec * sampleRate));

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  const ctx = new OfflineCtx(2, totalFrames, sampleRate);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-16, 0);
  compressor.knee.setValueAtTime(14, 0);
  compressor.ratio.setValueAtTime(3.0, 0);
  compressor.attack.setValueAtTime(0.005, 0);
  compressor.release.setValueAtTime(0.14, 0);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(1.06, 0);
  compressor.connect(masterGain).connect(ctx.destination);

  const voiceHighpass = ctx.createBiquadFilter();
  voiceHighpass.type = 'highpass';
  voiceHighpass.frequency.setValueAtTime(85, 0);

  const voicePresence = ctx.createBiquadFilter();
  voicePresence.type = 'peaking';
  voicePresence.frequency.setValueAtTime(3100, 0);
  voicePresence.Q.setValueAtTime(1.1, 0);
  voicePresence.gain.setValueAtTime(2.2, 0);

  voiceHighpass.connect(voicePresence).connect(compressor);

  // 1. Place the SINGLE unbroken voiceover track at 0.0s (100% seamless & consistent!)
  if (unifiedOrSegmentPcm24k instanceof Float32Array) {
    if (unifiedOrSegmentPcm24k.length > 0) {
      const clipBuf = ctx.createBuffer(1, unifiedOrSegmentPcm24k.length, APP_CONFIG.tts.rawSampleRate);
      clipBuf.copyToChannel(new Float32Array(unifiedOrSegmentPcm24k), 0);
      const src = ctx.createBufferSource();
      src.buffer = clipBuf;
      src.connect(voiceHighpass);
      src.start(0);
    }
  } else {
    scenes.forEach((scene, idx) => {
      const pcm = unifiedOrSegmentPcm24k[idx];
      if (!pcm || pcm.length === 0) return;
      const clipBuf = ctx.createBuffer(1, pcm.length, APP_CONFIG.tts.rawSampleRate);
      clipBuf.copyToChannel(new Float32Array(pcm), 0);
      const src = ctx.createBufferSource();
      src.buffer = clipBuf;
      src.connect(voiceHighpass);
      src.start(scene.startSec);
    });
  }

  // 2. Schedule transition whooshes & per-scene procedural Motion SFX cues
  const sfxBus = ctx.createGain();
  sfxBus.gain.setValueAtTime(0.75, 0);
  sfxBus.connect(compressor);

  scenes.forEach((scene, idx) => {
    if (idx > 0) {
      const transSfx: SfxType =
        scene.transitionIn === 'hard_punch'
          ? 'impact'
          : scene.transitionIn === 'split_shutter'
            ? 'shutter'
            : 'whoosh';
      scheduleProceduralSfx(ctx, sfxBus, Math.max(0.02, scene.startSec - 0.14), transSfx, 0.34);
    } else {
      scheduleProceduralSfx(ctx, sfxBus, 0.03, 'impact', 0.3);
    }

    const cues: SfxCue[] = Array.isArray(scene.sfxCues) ? scene.sfxCues : [];
    cues.forEach((cue) => {
      const cueTime = scene.startSec + Math.max(0, Math.min(0.92, cue.offsetRatio)) * scene.durationSec;
      scheduleProceduralSfx(ctx, sfxBus, cueTime, cue.type, cue.gain ?? 0.28);
    });
  });

  return await ctx.startRendering();
}
