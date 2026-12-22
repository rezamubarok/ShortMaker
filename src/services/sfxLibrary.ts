import { APP_CONFIG, isLocalDevHost } from '../config/appConfig';
import type { SfxType } from '../types/motion';
import { INLINE_SFX_MP3_BASE64 } from './sfxInlineData';

export type SfxAssetKey = Exclude<SfxType, 'chime'> | 'whoosh2';

export const SFX_ASSET_KEYS: readonly SfxAssetKey[] = [
  'whoosh',
  'whoosh2',
  'pop',
  'type_click',
  'tick',
  'impact',
  'riser',
  'shutter',
  'marker',
] as const;

const rawBytesCache = new Map<SfxAssetKey, ArrayBuffer>();

function decodeBase64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary =
    typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function getSfxCandidateUrls(key: SfxAssetKey): string[] {
  const filename = `${key}.mp3`;
  const tagUrl = `https://cdn.jsdelivr.net/gh/rezamubarok/ShortMaker@v${APP_CONFIG.version}/dist/sfx/${filename}`;
  const mainUrl = `https://cdn.jsdelivr.net/gh/rezamubarok/ShortMaker@main/dist/sfx/${filename}`;

  if (isLocalDevHost()) {
    return [`/sfx/${filename}`, mainUrl];
  }
  return [tagUrl, mainUrl];
}

async function getSfxArrayBuffer(key: SfxAssetKey): Promise<ArrayBuffer | null> {
  const cached = rawBytesCache.get(key);
  if (cached) {
    return cached.slice(0);
  }

  // Primary path: ZERO-network inline CC0 MP3 bytes (100% immune to Gemini Canvas CSP/CORS!)
  const inlineB64 = INLINE_SFX_MP3_BASE64[key];
  if (inlineB64) {
    const buf = decodeBase64ToArrayBuffer(inlineB64);
    rawBytesCache.set(key, buf);
    return buf.slice(0);
  }

  // Fallback path: fetch from local/CDN
  const urls = getSfxCandidateUrls(key);
  for (const url of urls) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 256) {
        rawBytesCache.set(key, buf);
        return buf.slice(0);
      }
    } catch {
      // try next
    }
  }
  return null;
}

/**
 * Decodes all 10 studio CC0 `.mp3` SFX samples into ready-to-mix `AudioBuffer`s
 * directly from embedded inline bytes (0ms latency, 100% reliable in Gemini Canvas & mobile!).
 */
export async function loadStudioSfxBuffers(
  audioCtx: BaseAudioContext
): Promise<Map<SfxAssetKey, AudioBuffer>> {
  const map = new Map<SfxAssetKey, AudioBuffer>();

  await Promise.all(
    SFX_ASSET_KEYS.map(async (key) => {
      try {
        const raw = await getSfxArrayBuffer(key);
        if (!raw) return;
        const decoded = await audioCtx.decodeAudioData(raw);
        if (decoded && decoded.length > 0) {
          map.set(key, decoded);
        }
      } catch {
        // fallback to procedural SFX if decodeAudioData unsupported in headless test env
      }
    })
  );

  return map;
}
