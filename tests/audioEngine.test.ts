import { describe, expect, it } from 'vitest';
import {
  alignWordsToAudioEnvelope,
  decodePcm16Base64ToFloat32,
  estimatePhoneticWeight,
  normalizeVoiceoverPcm,
  splitUnifiedPcmIntoSegments,
  trimLeadingTrailingSilence,
} from '../src/services/audioEngine';
import type { ScriptPlan } from '../src/types/motion';

describe('audioEngine PCM decoding and word alignment', () => {
  it('decodes signed 16-bit little-endian PCM base64 accurately', () => {
    // Two samples: 0 (0x0000) and +16384 (0x00 0x40 -> 0.5) and -32768 (0x00 0x80 -> -1.0)
    const buf = Buffer.from([0x00, 0x00, 0x00, 0x40, 0x00, 0x80]);
    const out = decodePcm16Base64ToFloat32(buf.toString('base64'));
    expect(out.length).toBe(3);
    expect(out[0]).toBeCloseTo(0, 4);
    expect(out[1]).toBeCloseTo(0.5, 3);
    expect(out[2]).toBeCloseTo(-1, 4);
  });

  it('trims leading and trailing silence while retaining speech body', () => {
    const sr = 1000;
    const pcm = new Float32Array(1000);
    for (let i = 300; i < 700; i++) {
      pcm[i] = Math.sin(i * 0.2) * 0.6;
    }
    const trimmed = trimLeadingTrailingSilence(pcm, sr, 0.01);
    expect(trimmed.length).toBeLessThan(pcm.length);
    expect(trimmed.length).toBeGreaterThan(380);
  });

  it('produces monotonic word timings inside segment boundaries', () => {
    const sr = 24000;
    const dur = 3.2;
    const pcm = new Float32Array(Math.floor(sr * dur));
    for (let i = 2000; i < pcm.length - 2000; i++) {
      pcm[i] = Math.sin(i * 0.05) * 0.4;
    }

    const timings = alignWordsToAudioEnvelope(
      'Tidur kurang 6 jam merusak fokus otak 40%',
      pcm,
      sr,
      5.0,
      dur,
      ['fokus']
    );

    expect(timings.length).toBe(8);
    for (let i = 0; i < timings.length; i++) {
      expect(timings[i].startSec).toBeGreaterThanOrEqual(5.0);
      expect(timings[i].endSec).toBeLessThanOrEqual(5.0 + dur + 0.01);
      expect(timings[i].endSec).toBeGreaterThan(timings[i].startSec);
      if (i > 0) {
        expect(timings[i].startSec).toBeGreaterThanOrEqual(timings[i - 1].startSec);
      }
    }
    expect(timings.find((w) => w.word === 'fokus')?.emphasis).toBe(true);
    expect(timings.find((w) => w.word === '40%')?.emphasis).toBe(true);
  });

  it('splits a single unified TTS waveform at genuine silence valleys across segments', () => {
    const sr = 24000;
    // Build a 9-second waveform with clear silence valleys at 3.0s and 6.0s
    const pcm = new Float32Array(sr * 9);
    const fillSpeech = (startSec: number, endSec: number) => {
      for (let i = Math.floor(startSec * sr); i < Math.floor(endSec * sr); i++) {
        pcm[i] = Math.sin(i * 0.04) * 0.5;
      }
    };
    fillSpeech(0.05, 2.85);
    fillSpeech(3.15, 5.85);
    fillSpeech(6.15, 8.9);

    const plan: ScriptPlan = {
      topic: 'sleep',
      language: 'id',
      ctaMode: 'follow',
      durationPreset: 'quick',
      title: 'Sleep Test',
      narrativeTone: 'Explainer',
      ttsVoiceName: 'Kore',
      ttsStyleInstruction: 'Clear',
      speakingRateHint: 1.0,
      segments: [
        { index: 0, beatRole: 'hook', narration: 'Tidur kurang enam jam merusak fokus otak kamu', visualIntent: 'brain' },
        { index: 1, beatRole: 'proof', narration: 'Memori jangka pendek turun drastis empat puluh persen', visualIntent: 'chart' },
        { index: 2, beatRole: 'payoff', narration: 'Mulai malam ini jaga tidur tujuh jam rutin', visualIntent: 'check' },
      ],
    };

    const segs = splitUnifiedPcmIntoSegments(pcm, plan);
    expect(segs.length).toBe(3);
    // Boundaries should snap right into the silence valleys (~3.0s and ~6.0s)
    expect(segs[0].endSec).toBeGreaterThan(2.75);
    expect(segs[0].endSec).toBeLessThan(3.25);
    expect(segs[1].endSec).toBeGreaterThan(5.75);
    expect(segs[1].endSec).toBeLessThan(6.25);
    expect(segs[2].endSec).toBeCloseTo(9.0, 1);
  });

  it('expands numbers, currency, percentages, and acronyms into accurate spoken syllable weight', () => {
    const plainShort = estimatePhoneticWeight('tes', 'id');
    const currencyLong = estimatePhoneticWeight('Rp1.3M', 'id');
    const percentLong = estimatePhoneticWeight('40%', 'id');
    expect(currencyLong).toBeGreaterThan(plainShort * 4);
    expect(percentLong).toBeGreaterThan(plainShort * 3);
  });

  it('normalizes quiet narrator voiceover cleanly to broadcast target RMS without hard clipping', () => {
    const sr = 24000;
    const quietVoice = new Float32Array(sr);
    for (let i = 2000; i < sr - 2000; i++) {
      quietVoice[i] = Math.sin(i * 0.05) * 0.12;
    }
    const norm = normalizeVoiceoverPcm(quietVoice, 0.26);
    let maxPeak = 0;
    let sumSq = 0;
    for (let i = 2000; i < sr - 2000; i++) {
      const a = Math.abs(norm[i]);
      if (a > maxPeak) maxPeak = a;
      sumSq += norm[i] * norm[i];
    }
    const rms = Math.sqrt(sumSq / (sr - 4000));
    expect(rms).toBeGreaterThan(0.22);
    expect(rms).toBeLessThan(0.31);
    expect(maxPeak).toBeLessThan(0.99);
  });
});
