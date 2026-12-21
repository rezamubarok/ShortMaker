import { APP_CONFIG } from '../config/appConfig';
import type { ArtDirectionSpec, SceneSpec } from '../types/motion';
import { callGeminiGenerateContent } from './geminiClient';

/**
 * Flood-fills the solid outer chroma/studio background into clean alpha transparency
 * so AI editorial illustrations float as crisp motion-graphics stickers with zero square box!
 */
async function removeSolidBackgroundToSticker(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = Math.min(768, img.naturalWidth || 512);
        const h = Math.min(768, img.naturalHeight || 512);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // Sample average corner color (4 corners)
        const corners = [
          0,
          (w - 1) * 4,
          ((h - 1) * w) * 4,
          ((h - 1) * w + (w - 1)) * 4,
        ];
        let br = 0;
        let bg = 0;
        let bb = 0;
        for (const idx of corners) {
          br += d[idx];
          bg += d[idx + 1];
          bb += d[idx + 2];
        }
        br /= 4;
        bg /= 4;
        bb /= 4;

        // BFS flood-fill from image border so inner matching pixels stay untouched
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const colorDist = (pIdx: number) => {
          const i = pIdx * 4;
          const dr = d[i] - br;
          const dg = d[i + 1] - bg;
          const db = d[i + 2] - bb;
          return Math.sqrt(dr * dr + dg * dg + db * db);
        };

        const enqueueIfBg = (x: number, y: number) => {
          const p = y * w + x;
          if (visited[p]) return;
          if (colorDist(p) < 58) {
            visited[p] = 1;
            queue[tail++] = p;
          }
        };

        for (let x = 0; x < w; x++) {
          enqueueIfBg(x, 0);
          enqueueIfBg(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueueIfBg(0, y);
          enqueueIfBg(w - 1, y);
        }

        while (head < tail) {
          const p = queue[head++];
          const x = p % w;
          const y = (p - x) / w;
          d[p * 4 + 3] = 0; // transparent

          if (x > 0) enqueueIfBg(x - 1, y);
          if (x < w - 1) enqueueIfBg(x + 1, y);
          if (y > 0) enqueueIfBg(x, y - 1);
          if (y < h - 1) enqueueIfBg(x, y + 1);
        }

        // Soft 1px feathering on boundary pixels
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            if (d[p * 4 + 3] > 0) {
              const hasTransparentNeighbor =
                d[(p - 1) * 4 + 3] === 0 ||
                d[(p + 1) * 4 + 3] === 0 ||
                d[(p - w) * 4 + 3] === 0 ||
                d[(p + w) * 4 + 3] === 0;
              if (hasTransparentNeighbor && colorDist(p) < 86) {
                d[p * 4 + 3] = Math.floor(d[p * 4 + 3] * 0.35);
              }
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function generateSingleCutoutImage(
  cutoutPrompt: string,
  artDirection: ArtDirectionSpec
): Promise<{ dataUrl: string | null; modelUsed: string }> {
  const styleHint =
    artDirection.styleFamily === 'editorial_paper'
      ? 'editorial magazine collage cutout illustration, crisp ink contour, paper texture feel'
      : artDirection.styleFamily === 'flat_vibrant'
        ? 'Kurzgesagt-inspired modern flat vector editorial illustration, bold geometric shapes, vibrant shading'
        : 'sleek modern editorial 3D-flat motion graphics hero icon illustration, crisp edges, studio lighting';

  const fullPrompt = `Create a single centered ${styleHint} depicting: ${cutoutPrompt}.
CRITICAL RULES:
- Place the subject cleanly centered on a 100% solid uniform pure neon-green chroma background (#00FF00) with ZERO floor shadows, ZERO gradients, ZERO text, ZERO letters, ZERO watermarks.
- Make the object iconic, bold, clear silhouette, easy to read on a mobile screen.`;

  try {
    const { data, modelUsed } = await callGeminiGenerateContent(
      APP_CONFIG.models.image,
      {
        contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
        generationConfig: {
          responseModalities: ['IMAGE'],
        },
      },
      { maxRetries: 1 }
    );

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const imgPart = parts.find((p) => p.inlineData?.data);
    if (!imgPart?.inlineData?.data) {
      return { dataUrl: null, modelUsed: 'none' };
    }

    const rawUrl = `data:${imgPart.inlineData.mimeType || 'image/png'};base64,${imgPart.inlineData.data}`;
    const stickerUrl = await removeSolidBackgroundToSticker(rawUrl);
    return { dataUrl: stickerUrl, modelUsed };
  } catch {
    return { dataUrl: null, modelUsed: 'fallback-procedural' };
  }
}

export async function populateOptionalCutouts(
  scenes: SceneSpec[],
  artDirection: ArtDirectionSpec,
  onProgress?: (done: number, total: number) => void
): Promise<{ generatedCount: number; modelUsed: string }> {
  const targets = scenes
    .filter((s) => s.moduleType === 'editorial_cutout_stage' && s.cutoutPrompt && !s.cutoutImageDataUrl)
    .slice(0, 2); // Cap at 2 per video so Auto-Pilot stays fast & snappy

  if (targets.length === 0) {
    return { generatedCount: 0, modelUsed: 'skipped' };
  }

  let done = 0;
  let generatedCount = 0;
  let lastModel = 'none';

  for (const scene of targets) {
    const res = await generateSingleCutoutImage(scene.cutoutPrompt!, artDirection);
    if (res.dataUrl) {
      scene.cutoutImageDataUrl = res.dataUrl;
      generatedCount++;
      lastModel = res.modelUsed;
    } else {
      // Graceful downgrade to crisp procedural stat/headline if image model unavailable
      scene.moduleType = 'stat_spotlight_ring';
      scene.moduleData = {
        bigValue: scene.headline.slice(0, 14),
        label: scene.sublabel || scene.narration.slice(0, 42),
        orbitTags: ['KEY FACT', 'FOCUS', 'INSIGHT'],
      };
    }
    done++;
    onProgress?.(done, targets.length);
  }

  return { generatedCount, modelUsed: lastModel };
}
