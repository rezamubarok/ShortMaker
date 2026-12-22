import { APP_CONFIG } from '../config/appConfig';
import { buildAccurateSfxTimeline } from '../engine/sfxChoreographer';
import type { SceneSpec, ScriptPlan, SfxType, WordTiming } from '../types/motion';
import { callGeminiGenerateContent } from './geminiClient';
import { loadStudioSfxBuffers, type SfxAssetKey } from './sfxLibrary';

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

/**
 * Estimates true spoken syllable weight in Indonesian or English, expanding numbers,
 * currency, percentages, and tech acronyms ("40%", "Rp 1.3M", "AI", "GPU") that look
 * short in text but take many syllables to speak aloud!
 */
export function estimatePhoneticWeight(text: string, language: 'id' | 'en' = 'id'): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 4;

  return words.reduce((acc, rawWord) => {
    let w = rawWord;
    let extra = 0;

    // Pause punctuation adds real breath time
    if (/[.!?]$/.test(w)) extra += 4.2;
    else if (/[,;:—–]$/.test(w)) extra += 2.2;

    // Currency & symbols spoken as full words
    if (/^rp\.?/i.test(w)) {
      extra += 3.0; // "rupiah"
      w = w.replace(/^rp\.?/i, '');
    }
    if (w.includes('$')) extra += language === 'id' ? 2.5 : 2.0;
    if (w.includes('%')) extra += language === 'id' ? 2.5 : 2.2; // "persen" / "percent"
    if (/\d+x$/i.test(w)) extra += language === 'id' ? 2.2 : 1.5; // "kali" / "times"

    // Large numbers / digits take multiple syllables to read aloud
    const digits = w.replace(/\D/g, '');
    if (digits.length > 0) {
      extra += digits.length * (language === 'id' ? 2.6 : 2.1);
      if (/[.,]\d/.test(w)) extra += 2.0; // "koma" / "point"
      if (/(jt|m|b|k|rb)$/i.test(w)) extra += 2.6; // "juta" / "miliar" / "billion"
    }

    // Spelled-out acronyms (AI, GPU, CPU, CEO, ROI, UX, UI)
    const cleanAlpha = w.replace(/[^a-zA-Z\u00C0-\u024F]/g, '');
    if (cleanAlpha.length >= 2 && cleanAlpha.length <= 4 && cleanAlpha === cleanAlpha.toUpperCase()) {
      extra += cleanAlpha.length * 1.6;
    } else if (cleanAlpha.length > 0) {
      // Count vowel clusters as reliable syllable proxy in both ID & EN
      const vowelGroups = cleanAlpha.toLowerCase().match(/[aiueoy]+/g);
      const syllables = Math.max(1, vowelGroups ? vowelGroups.length : Math.ceil(cleanAlpha.length / 3));
      extra += syllables * (language === 'id' ? 1.35 : 1.25);
    }

    return acc + Math.max(1.5, extra);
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
 * Splits a SINGLE unified full-video TTS waveform cleanly across all script segments using
 * Global Dynamic Programming (DP) over true silence valleys + spoken-syllable weighting!
 * Ensures every visual scene cut lands on the EXACT sentence pause with zero drift.
 */
export function splitUnifiedPcmIntoSegments(
  fullPcm24k: Float32Array,
  plan: ScriptPlan
): SynthesizedSegmentAudio[] {
  const sampleRate = APP_CONFIG.tts.rawSampleRate;
  const totalSec = fullPcm24k.length / sampleRate;
  const n = plan.segments.length;
  if (n <= 1) {
    const dur = Number(Math.max(1.0, totalSec).toFixed(3));
    return [
      {
        index: 0,
        pcm24k: fullPcm24k,
        durationSec: dur,
        startSec: 0,
        endSec: dur,
        wordTimings: alignWordsToAudioEnvelope(
          plan.segments[0]?.narration || '',
          fullPcm24k,
          sampleRate,
          0,
          dur,
          plan.segments[0]?.emphasisWords
        ),
      },
    ];
  }

  const { rms, maxRms, frameSec, frameCount } = computeRmsEnvelope(fullPcm24k, sampleRate, 0.02);

  // Smooth RMS over 100ms window (5 frames) to isolate genuine sentence breath pauses
  const smooth = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    let cnt = 0;
    for (let k = -2; k <= 2; k++) {
      const idx = f + k;
      if (idx >= 0 && idx < frameCount) {
        sum += rms[idx];
        cnt++;
      }
    }
    smooth[f] = sum / Math.max(1, cnt) / maxRms;
  }

  // Collect candidate pause valleys (local minima with low energy) + uniform backup ticks
  interface PauseCandidate {
    sec: number;
    energy: number;
    pauseDurSec: number;
  }
  const candidates: PauseCandidate[] = [];
  const quietThresh = 0.16;

  let inQuiet = false;
  let qStart = 0;
  for (let f = 2; f < frameCount - 2; f++) {
    if (smooth[f] < quietThresh) {
      if (!inQuiet) {
        inQuiet = true;
        qStart = f;
      }
    } else if (inQuiet) {
      inQuiet = false;
      const qEnd = f - 1;
      const dur = (qEnd - qStart + 1) * frameSec;
      if (dur >= 0.06) {
        // Pick deepest midpoint frame inside quiet valley
        let minF = Math.floor((qStart + qEnd) / 2);
        let minE = smooth[minF];
        for (let j = qStart; j <= qEnd; j++) {
          if (smooth[j] < minE) {
            minE = smooth[j];
            minF = j;
          }
        }
        candidates.push({
          sec: minF * frameSec,
          energy: minE,
          pauseDurSec: dur,
        });
      }
    }
  }

  // Expected cumulative syllable shares
  const segWeights = plan.segments.map((s) => estimatePhoneticWeight(s.narration, plan.language));
  const totalWeight = segWeights.reduce((a, b) => a + b, 0) || 1;
  const expectedBounds: number[] = [];
  let cumW = 0;
  for (let i = 0; i < n - 1; i++) {
    cumW += segWeights[i];
    expectedBounds.push((cumW / totalWeight) * totalSec);
  }

  // Ensure every expected boundary also has local fallback candidates in case TTS had zero silence
  for (const exp of expectedBounds) {
    const f = Math.max(2, Math.min(frameCount - 3, Math.round(exp / frameSec)));
    candidates.push({
      sec: exp,
      energy: smooth[f] + 0.35, // slight penalty vs true pause valley
      pauseDurSec: 0.02,
    });
  }
  candidates.sort((a, b) => a.sec - b.sec);

  // Deduplicate candidates closer than 0.18s (keep lower energy / longer pause)
  const deduped: PauseCandidate[] = [];
  for (const cand of candidates) {
    if (cand.sec < 0.75 || cand.sec > totalSec - 0.75) continue;
    const prev = deduped[deduped.length - 1];
    if (prev && cand.sec - prev.sec < 0.18) {
      if (cand.energy < prev.energy) deduped[deduped.length - 1] = cand;
    } else {
      deduped.push(cand);
    }
  }

  const numBounds = n - 1;
  const M = deduped.length;
  let chosenSecs: number[] = [...expectedBounds];

  if (M >= numBounds) {
    // Global Dynamic Programming: pick numBounds strictly increasing pause valleys
    // minimizing total (position deviation + energy + segment duration ratio mismatch)
    const INF = 1e12;
    const dp: number[][] = Array.from({ length: numBounds }, () => new Array(M).fill(INF));
    const parent: number[][] = Array.from({ length: numBounds }, () => new Array(M).fill(-1));

    const expectedSegDurs = segWeights.map((w) => (w / totalWeight) * totalSec);

    const nodeCost = (bIdx: number, cIdx: number): number => {
      const c = deduped[cIdx];
      const dev = Math.abs(c.sec - expectedBounds[bIdx]);
      const avgSeg = totalSec / n;
      // Reject wildly implausible deviations (> 65% of a full segment away)
      if (dev > Math.max(2.2, avgSeg * 0.75)) return INF;
      const pauseBonus = Math.min(0.45, c.pauseDurSec * 1.4);
      return (dev / Math.max(0.8, avgSeg)) * 1.65 + c.energy * 1.8 - pauseBonus;
    };

    for (let j = 0; j < M; j++) {
      const segDur = deduped[j].sec;
      const durRatioErr = Math.abs(segDur - expectedSegDurs[0]) / Math.max(1.0, expectedSegDurs[0]);
      if (segDur >= 0.75) {
        dp[0][j] = nodeCost(0, j) + durRatioErr * 0.85;
      }
    }

    for (let b = 1; b < numBounds; b++) {
      const expDur = expectedSegDurs[b];
      for (let j = b; j < M; j++) {
        const baseCost = nodeCost(b, j);
        if (baseCost >= INF) continue;
        for (let prevJ = b - 1; prevJ < j; prevJ++) {
          if (dp[b - 1][prevJ] >= INF) continue;
          const segDur = deduped[j].sec - deduped[prevJ].sec;
          if (segDur < 0.75) continue;
          const durRatioErr = Math.abs(segDur - expDur) / Math.max(1.0, expDur);
          const totalC = dp[b - 1][prevJ] + baseCost + durRatioErr * 0.9;
          if (totalC < dp[b][j]) {
            dp[b][j] = totalC;
            parent[b][j] = prevJ;
          }
        }
      }
    }

    // Pick best ending candidate accounting for final segment duration
    let bestLast = -1;
    let bestScore = INF;
    const lastExpDur = expectedSegDurs[n - 1];
    for (let j = numBounds - 1; j < M; j++) {
      if (dp[numBounds - 1][j] >= INF) continue;
      const tailDur = totalSec - deduped[j].sec;
      if (tailDur < 0.75) continue;
      const tailErr = Math.abs(tailDur - lastExpDur) / Math.max(1.0, lastExpDur);
      const score = dp[numBounds - 1][j] + tailErr * 0.9;
      if (score < bestScore) {
        bestScore = score;
        bestLast = j;
      }
    }

    if (bestLast !== -1) {
      const recovered = new Array<number>(numBounds);
      let cur = bestLast;
      for (let b = numBounds - 1; b >= 0; b--) {
        recovered[b] = deduped[cur].sec;
        cur = parent[b][cur];
      }
      chosenSecs = recovered;
    }
  }

  const boundarySamples: number[] = [0];
  for (const sec of chosenSecs) {
    const prev = boundarySamples[boundarySamples.length - 1];
    const samp = Math.max(
      prev + Math.floor(sampleRate * 0.7),
      Math.min(fullPcm24k.length - Math.floor(sampleRate * 0.7), Math.round(sec * sampleRate))
    );
    boundarySamples.push(samp);
  }
  boundarySamples.push(fullPcm24k.length);

  const segments: SynthesizedSegmentAudio[] = [];
  for (let i = 0; i < n; i++) {
    const s0 = boundarySamples[i];
    const s1 = boundarySamples[i + 1];
    const slice = fullPcm24k.slice(s0, s1);
    const startSec = Number((s0 / sampleRate).toFixed(3));
    const endSec = Number((s1 / sampleRate).toFixed(3));
    const durationSec = Number(Math.max(0.75, endSec - startSec).toFixed(3));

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

  // default fallback: soft pop (chime bell removed!)
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(300, t);
  osc.frequency.exponentialRampToValueAtTime(720, t + 0.05);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.001, t);
  amp.gain.linearRampToValueAtTime(g * 0.32, t + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  osc.connect(amp).connect(dest);
  osc.start(t);
  osc.stop(t + 0.11);
}

/**
 * Normalizes narrator voiceover PCM cleanly to a consistent broadcast active RMS (-14 dBFS)
 * with soft peak protection so EVERY Gemini voice sits upfront, warm, and clearly louder than SFX.
 */
export function normalizeVoiceoverPcm(samples: Float32Array, targetActiveRms = 0.26): Float32Array {
  if (samples.length === 0) return samples;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  if (peak < 0.005) return samples;

  const activeThresh = peak * 0.08;
  let sumSq = 0;
  let count = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (Math.abs(v) >= activeThresh) {
      sumSq += v * v;
      count++;
    }
  }
  const curActiveRms = Math.sqrt(sumSq / Math.max(1, count));
  if (curActiveRms < 0.002) return samples;

  // Lift quiet/moderate TTS cleanly to upfront broadcast speech loudness (-11.7 dBFS active RMS)
  const gain = Math.max(0.85, Math.min(3.4, targetActiveRms / curActiveRms));
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i] * gain;
    // Transparent soft saturation above 0.90 so voice is loud & warm with zero harsh clipping
    out[i] = Math.abs(x) > 0.9 ? Math.sign(x) * (0.9 + 0.08 * Math.tanh((Math.abs(x) - 0.9) * 5)) : x;
  }
  return out;
}

/**
 * Psychoacoustically balanced trims for the -17.0 dBFS remastered SFX pack:
 * - Sustained tonal bells (`chime` "tingtung") sit much lower (0.42) so they feel subtle & classy
 * - Broadband air swooshes (`whoosh`) sit fuller (1.08) so transitions read clearly on phone speakers
 * - Combined with sfxBus (0.56) vs loud broadcast Narrator (100%), SFX sit cleanly at ~60% of voice!
 */
const STUDIO_SFX_LEVELS: Record<SfxType, number> = {
  whoosh: 1.08,
  impact: 0.86,
  pop: 0.85,
  type_click: 0.88,
  tick: 0.78,
  chime: 0, // Disabled permanently
  shutter: 0.84,
  marker: 0.76,
  riser: 0.68,
};

function scheduleStudioOrFallbackSfx(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  studioBuffers: Map<SfxAssetKey, AudioBuffer>,
  playStartSec: number,
  type: SfxType,
  gainScale = 1.0,
  variantIndex = 0,
  preferredAssetKey?: SfxAssetKey,
  bufferOffsetSec = 0
): void {
  if (type === 'chime') return; // Chime ("ting-tung") disabled permanently!
  const t = Math.max(0.005, playStartSec);
  const key: SfxAssetKey =
    preferredAssetKey && studioBuffers.has(preferredAssetKey)
      ? preferredAssetKey
      : type === 'whoosh' && variantIndex % 2 === 1 && studioBuffers.has('whoosh2')
        ? 'whoosh2'
        : type;
  const sampleBuf = studioBuffers.get(key);

  if (sampleBuf) {
    const src = ctx.createBufferSource();
    src.buffer = sampleBuf;
    // Keep playbackRate near 1.0 (+/- 1.6%) so peak-aligned timing stays frame-accurate!
    const rateJitter = 1 + (((variantIndex * 37) % 5) - 2) * 0.008;
    src.playbackRate.setValueAtTime(rateJitter, t);

    const gNode = ctx.createGain();
    // Tight gain range (0.85..1.08) keeps SFX level super consistent across cues
    const safeScale = Math.max(0.85, Math.min(1.08, gainScale));
    const level = Math.max(0.28, Math.min(1.16, (STUDIO_SFX_LEVELS[type] ?? 0.85) * safeScale));
    gNode.gain.setValueAtTime(level, t);

    src.connect(gNode).connect(dest);
    const safeOffset = Math.max(0, Math.min(sampleBuf.duration - 0.02, bufferOffsetSec));
    src.start(t, safeOffset);
    return;
  }

  // Fallback procedural SFX (kept cleanly below narrator)
  scheduleProceduralSfx(ctx, dest, t, type, Math.min(0.45, 0.35 * gainScale));
}

/**
 * Renders the final 48kHz stereo broadcast mix from the SINGLE continuous voiceover PCM
 * + REAL studio CC0 Motion SFX hosted in `dist/sfx/*.mp3` on a dedicated parallel SFX bus
 * (so voice compression NEVER drowns out whooshes, pops, clicks, or impacts!).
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

  // Preload all 10 studio CC0 MP3 samples (67 KB total, cached after first load)
  const studioBuffers = await loadStudioSfxBuffers(ctx);

  // Final master peak safety limiter (loud, punchy short-form broadcast ceiling)
  const masterLimiter = ctx.createDynamicsCompressor();
  masterLimiter.threshold.setValueAtTime(-0.8, 0);
  masterLimiter.knee.setValueAtTime(2, 0);
  masterLimiter.ratio.setValueAtTime(18, 0);
  masterLimiter.attack.setValueAtTime(0.001, 0);
  masterLimiter.release.setValueAtTime(0.055, 0);
  masterLimiter.connect(ctx.destination);

  // Dedicated Narrator Voiceover Chain (100% HERO — loud, warm, upfront broadcast vocal!)
  const voiceCompressor = ctx.createDynamicsCompressor();
  voiceCompressor.threshold.setValueAtTime(-16, 0);
  voiceCompressor.knee.setValueAtTime(10, 0);
  voiceCompressor.ratio.setValueAtTime(3.0, 0);
  voiceCompressor.attack.setValueAtTime(0.004, 0);
  voiceCompressor.release.setValueAtTime(0.12, 0);

  // Post-compressor makeup gain (+3.8 dB) guarantees loud, authoritative narrator at 100%!
  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(1.55, 0);

  const voiceHighpass = ctx.createBiquadFilter();
  voiceHighpass.type = 'highpass';
  voiceHighpass.frequency.setValueAtTime(85, 0);

  const voicePresence = ctx.createBiquadFilter();
  voicePresence.type = 'peaking';
  voicePresence.frequency.setValueAtTime(2900, 0);
  voicePresence.Q.setValueAtTime(1.0, 0);
  voicePresence.gain.setValueAtTime(2.6, 0);

  voiceHighpass
    .connect(voicePresence)
    .connect(voiceCompressor)
    .connect(voiceGain)
    .connect(masterLimiter);

  // 1. Place the SINGLE unbroken, broadcast-normalized voiceover track at 0.0s
  if (unifiedOrSegmentPcm24k instanceof Float32Array) {
    if (unifiedOrSegmentPcm24k.length > 0) {
      const normalized = normalizeVoiceoverPcm(unifiedOrSegmentPcm24k);
      const clipBuf = ctx.createBuffer(1, normalized.length, APP_CONFIG.tts.rawSampleRate);
      clipBuf.copyToChannel(new Float32Array(normalized), 0);
      const src = ctx.createBufferSource();
      src.buffer = clipBuf;
      src.connect(voiceHighpass);
      src.start(0);
    }
  } else {
    scenes.forEach((scene, idx) => {
      const pcm = unifiedOrSegmentPcm24k[idx];
      if (!pcm || pcm.length === 0) return;
      const normalized = normalizeVoiceoverPcm(pcm);
      const clipBuf = ctx.createBuffer(1, normalized.length, APP_CONFIG.tts.rawSampleRate);
      clipBuf.copyToChannel(new Float32Array(normalized), 0);
      const src = ctx.createBufferSource();
      src.buffer = clipBuf;
      src.connect(voiceHighpass);
      src.start(scene.startSec);
    });
  }

  // 2. Stable Controlled Parallel SFX Bus (~60% of Narrator 100%):
  //    - Strict -12 dBFS SFX-bus limiter ensures even layered SFX never intrude on the narrator
  //    - sfxBus gain (0.56) delivers crisp, balanced ~60% support volume beneath loud narration!
  const sfxBusLimiter = ctx.createDynamicsCompressor();
  sfxBusLimiter.threshold.setValueAtTime(-12.0, 0);
  sfxBusLimiter.knee.setValueAtTime(4, 0);
  sfxBusLimiter.ratio.setValueAtTime(14, 0);
  sfxBusLimiter.attack.setValueAtTime(0.001, 0);
  sfxBusLimiter.release.setValueAtTime(0.055, 0);

  const sfxBus = ctx.createGain();
  sfxBus.gain.setValueAtTime(0.56, 0);
  sfxBus.connect(sfxBusLimiter).connect(masterLimiter);

  // Schedule all peak-aligned, frame-exact transition + module animation SFX events!
  const timelineEvents = buildAccurateSfxTimeline(scenes, totalDurationSec);
  timelineEvents.forEach((ev) => {
    scheduleStudioOrFallbackSfx(
      ctx,
      sfxBus,
      studioBuffers,
      ev.playStartSec,
      ev.type,
      ev.gainScale,
      ev.variantIndex,
      ev.assetKey,
      ev.bufferOffsetSec
    );
  });

  return await ctx.startRendering();
}
