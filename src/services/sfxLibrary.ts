import { APP_CONFIG, isLocalDevHost } from '../config/appConfig';
import type { SfxType } from '../types/motion';

export type SfxAssetKey = SfxType | 'whoosh2';

export const SFX_ASSET_KEYS: readonly SfxAssetKey[] = [
  'whoosh',
  'whoosh2',
  'pop',
  'type_click',
  'tick',
  'impact',
  'riser',
  'chime',
  'shutter',
  'marker',
] as const;

// Cache raw fetched ArrayBuffers in memory so repeated mixes / remodels are instant (0 network wait!)
const rawBytesCache = new Map<SfxAssetKey, ArrayBuffer>();

export function getSfxCandidateUrls(key: SfxAssetKey): string[] {
  const filename = `${key}.mp3`;
  const tagUrl = `https://cdn.jsdelivr.net/gh/rezamubarok/ShortMaker@v${APP_CONFIG.version}/dist/sfx/${filename}`;
  const mainUrl = `https://cdn.jsdelivr.net/gh/rezamubarok/ShortMaker@main/dist/sfx/${filename}`;

  if (isLocalDevHost()) {
    return [`/sfx/${filename}`, mainUrl];
  }
  return [tagUrl, mainUrl];
}

async function fetchSfxArrayBuffer(key: SfxAssetKey): Promise<ArrayBuffer | null> {
  const cached = rawBytesCache.get(key);
  if (cached) {
    return cached.slice(0);
  }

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
      // try next fallback URL
    }
  }
  return null;
}

/**
 * Loads and decodes all studio CC0 `.mp3` SFX samples hosted in `rezamubarok/ShortMaker`
 * into ready-to-mix `AudioBuffer`s for the given `BaseAudioContext` (OfflineAudioContext).
 */
export async function loadStudioSfxBuffers(
  audioCtx: BaseAudioContext
): Promise<Map<SfxAssetKey, AudioBuffer>> {
  const map = new Map<SfxAssetKey, AudioBuffer>();

  await Promise.all(
    SFX_ASSET_KEYS.map(async (key) => {
      try {
        const raw = await fetchSfxArrayBuffer(key);
        if (!raw) return;
        const decoded = await audioCtx.decodeAudioData(raw);
        if (decoded && decoded.length > 0) {
          map.set(key, decoded);
        }
      } catch {
        // graceful fallback to procedural backup for this key
      }
    })
  );

  return map;
}
