import { describe, expect, it } from 'vitest';
import {
  alignWordsToAudioEnvelope,
  decodePcm16Base64ToFloat32,
  trimLeadingTrailingSilence,
} from '../src/services/audioEngine';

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
});
