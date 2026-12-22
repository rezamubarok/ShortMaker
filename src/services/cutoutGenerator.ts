import { APP_CONFIG } from '../config/appConfig';
import type { ArtDirectionSpec, SceneSpec, StyleFamilyId } from '../types/motion';
import { callGeminiGenerateContent, callImagenPredict } from './geminiClient';

const STYLE_ART_PROMPTS: Record<StyleFamilyId, string> = {
  editorial_paper:
    'Vox and Johnny Harris editorial magazine collage illustration, warm tactile paper texture, crisp ink contours, rich halftone shading, cinematic journalistic composition',
  dark_keynote:
    'Apple Keynote / MagnatesMedia high-end dark studio 3D editorial illustration, dramatic volumetric rim lighting, deep obsidian atmosphere, glowing cyan and amber accents, ultra-clean studio render',
  poster_colorblock:
    'Bold modern neo-pop graphic novel illustration, vivid high-contrast lighting, dynamic dramatic perspective, punchy orange and electric cyan rim lights, razor-sharp stylized art',
  flat_vibrant:
    'Kurzgesagt-inspired modern flat geometric vector editorial illustration, vibrant layered gradients, glowing cosmic highlights, rich depth and charming stylized forms',
  grainy_gradient:
    'Futuristic luminous 3D glassmorphic and grainy-gradient editorial illustration, glowing violet and cyan aurora rim lighting, sleek abstract studio environment',
  clean_saas:
    'Clean modern Apple/Stripe 3D clay and frosted glass editorial illustration, bright studio daylight, soft tactile shadows, crisp blue and cobalt accents',
  brutalist_mono:
    'High-contrast Swiss editorial graphic print illustration, bold ink linework, stark monochrome tonal shading with punchy vermilion red and acid lime spot color accents',
  retro_analog:
    'Warm cinematic 1980s/90s analog editorial illustration, Kodak film warmth, subtle amber tungsten rim light, rich nostalgic texture and atmospheric depth',
};

/**
 * Flood-fills the solid chroma background into crisp transparency AND paints a genuine
 * white die-cut sticker contour around the subject silhouette (Vox / Ali Abdaal style!).
 */
async function removeSolidBackgroundToDieCutSticker(dataUrl: string): Promise<string> {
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
          (h - 1) * w * 4,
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

        const isChromaGreen = (pIdx: number) => {
          const i = pIdx * 4;
          return d[i + 1] > 140 && d[i + 1] > d[i] * 1.25 && d[i + 1] > d[i + 2] * 1.25;
        };

        const enqueueIfBg = (x: number, y: number) => {
          const p = y * w + x;
          if (visited[p]) return;
          if (colorDist(p) < 74 || isChromaGreen(p)) {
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
          d[p * 4 + 3] = 0;

          if (x > 0) enqueueIfBg(x - 1, y);
          if (x < w - 1) enqueueIfBg(x + 1, y);
          if (y > 0) enqueueIfBg(x, y - 1);
          if (y < h - 1) enqueueIfBg(x, y + 1);
        }

        // Despill green fringe on boundary pixels
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            if (d[p * 4 + 3] > 0) {
              const hasTransNeighbor =
                d[(p - 1) * 4 + 3] === 0 ||
                d[(p + 1) * 4 + 3] === 0 ||
                d[(p - w) * 4 + 3] === 0 ||
                d[(p + w) * 4 + 3] === 0;
              if (hasTransNeighbor && (colorDist(p) < 105 || isChromaGreen(p))) {
                d[p * 4 + 3] = 0;
              }
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        // Paint crisp white die-cut sticker outline around cleaned subject!
        const pad = 20;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = w + pad * 2;
        outCanvas.height = h + pad * 2;
        const oCtx = outCanvas.getContext('2d');
        if (!oCtx) {
          resolve(canvas.toDataURL('image/png'));
          return;
        }

        // Build solid white silhouette copy for clean sticker rim
        const silCanvas = document.createElement('canvas');
        silCanvas.width = w;
        silCanvas.height = h;
        const silCtx = silCanvas.getContext('2d');
        if (silCtx) {
          silCtx.drawImage(canvas, 0, 0);
          silCtx.globalCompositeOperation = 'source-in';
          silCtx.fillStyle = '#FFFFFF';
          silCtx.fillRect(0, 0, w, h);

          const outlineRadius = 7;
          const steps = 12;
          for (let i = 0; i < steps; i++) {
            const ang = (i / steps) * Math.PI * 2;
            oCtx.drawImage(
              silCanvas,
              pad + Math.cos(ang) * outlineRadius,
              pad + Math.sin(ang) * outlineRadius
            );
          }
        }

        oCtx.drawImage(canvas, pad, pad);
        resolve(outCanvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function buildVisualPrompt(
  subjectPrompt: string,
  artDirection: ArtDirectionSpec,
  mode: 'cutout_sticker' | 'hero_illustration' | 'editorial_backdrop'
): string {
  const styleDesc = STYLE_ART_PROMPTS[artDirection.styleFamily] || STYLE_ART_PROMPTS.dark_keynote;

  if (mode === 'cutout_sticker') {
    return [
      `Create a single bold, iconic centered object/character illustration of: ${subjectPrompt}.`,
      `Art style: ${styleDesc}.`,
      `CRITICAL ISOLATION RULE: Place the single subject cleanly centered with breathing room on a 100% flat uniform pure neon-green chroma key background (#00FF00). ZERO floor shadow, ZERO gradient, ZERO background props.`,
      `STRICT RULES: ZERO text, ZERO letters, ZERO numbers, ZERO watermarks, ZERO logos.`,
    ].join(' ');
  }

  return [
    `Create a stunning, cinematic, visually captivating editorial scene illustration depicting: ${subjectPrompt}.`,
    `Art style: ${styleDesc}.`,
    `Color harmony: harmonize naturally with primary color ${artDirection.palette.primary}, secondary ${artDirection.palette.secondary}, and background mood ${artDirection.isDarkTheme ? 'deep cinematic dark lighting' : 'clean rich editorial daylight'}.`,
    `Composition: bold dramatic focal subject in the center with rich visual storytelling details, strong depth of field, studio lighting, instantly eye-catching on a mobile screen.`,
    `STRICT RULES: ZERO text, ZERO words, ZERO letters, ZERO numbers, ZERO UI labels, ZERO watermarks.`,
  ].join(' ');
}

/**
 * Generates a bespoke AI visualization image using the exact proven Gemini Canvas pipeline:
 * 1) Gemini Image (`responseModalities: ['TEXT', 'IMAGE']`)
 * 2) Automatic fallback to Imagen 3 (`imagen-3.0-generate-002:predict`)!
 */
export async function generateSingleCutoutImage(
  cutoutPrompt: string,
  artDirection: ArtDirectionSpec,
  mode: 'cutout_sticker' | 'hero_illustration' | 'editorial_backdrop' = 'hero_illustration'
): Promise<{ dataUrl: string | null; modelUsed: string }> {
  const fullPrompt = buildVisualPrompt(cutoutPrompt, artDirection, mode);
  let rawBase64: string | null = null;
  let mimeType = 'image/png';
  let usedModel = 'none';

  // Attempt 1: Gemini Image models with proven ['TEXT', 'IMAGE'] modalities!
  try {
    const { data, modelUsed } = await callGeminiGenerateContent(
      APP_CONFIG.models.image,
      {
        contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
        },
      },
      { maxRetries: 1 }
    );

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const imgPart = parts.find((p) => p.inlineData?.data);
    if (imgPart?.inlineData?.data) {
      rawBase64 = imgPart.inlineData.data;
      mimeType = imgPart.inlineData.mimeType || 'image/png';
      usedModel = modelUsed;
    }
  } catch {
    // Fall through cleanly to Imagen 3
  }

  // Attempt 2: Proven Gemini Canvas Imagen 3 fallback (:predict)
  if (!rawBase64) {
    try {
      const imagen = await callImagenPredict(fullPrompt, {
        aspectRatio: mode === 'cutout_sticker' ? '1:1' : '4:3',
      });
      rawBase64 = imagen.base64;
      mimeType = imagen.mimeType;
      usedModel = imagen.modelUsed;
    } catch {
      return { dataUrl: null, modelUsed: 'fallback-procedural' };
    }
  }

  const rawUrl = `data:${mimeType};base64,${rawBase64}`;
  if (mode === 'cutout_sticker') {
    const stickerUrl = await removeSolidBackgroundToDieCutSticker(rawUrl);
    return { dataUrl: stickerUrl, modelUsed: usedModel };
  }

  return { dataUrl: rawUrl, modelUsed: usedModel };
}

/**
 * Generates bespoke AI visualization images in parallel batches (concurrency = 2)
 * for up to 6 scenes per video (hero illustrations, die-cut stickers, and editorial backdrops!).
 */
export async function populateOptionalCutouts(
  scenes: SceneSpec[],
  artDirection: ArtDirectionSpec,
  onProgress?: (done: number, total: number) => void
): Promise<{ generatedCount: number; attemptedCount: number; modelUsed: string }> {
  const targets = scenes
    .filter((s) => Boolean(s.cutoutPrompt) && !s.cutoutImageDataUrl)
    .slice(0, 6);

  if (targets.length === 0) {
    return { generatedCount: 0, attemptedCount: 0, modelUsed: 'skipped' };
  }

  let done = 0;
  let generatedCount = 0;
  let lastModel = 'none';
  let nextIdx = 0;
  const concurrency = 2;

  async function worker() {
    while (nextIdx < targets.length) {
      const idx = nextIdx++;
      const scene = targets[idx];
      const mode =
        scene.visualImageMode ??
        (scene.moduleType === 'editorial_cutout_stage'
          ? 'cutout_sticker'
          : scene.moduleType === 'illustrated_story_stage' || scene.moduleType === 'split_visual_data'
            ? 'hero_illustration'
            : 'editorial_backdrop');

      scene.visualImageMode = mode;
      const res = await generateSingleCutoutImage(scene.cutoutPrompt!, artDirection, mode);

      if (res.dataUrl) {
        scene.cutoutImageDataUrl = res.dataUrl;
        generatedCount++;
        lastModel = res.modelUsed;
      } else if (
        scene.moduleType === 'editorial_cutout_stage' ||
        scene.moduleType === 'illustrated_story_stage'
      ) {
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
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));

  return {
    generatedCount,
    attemptedCount: targets.length,
    modelUsed: lastModel,
  };
}
