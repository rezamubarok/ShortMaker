import { APP_CONFIG, getRuntimeConfig, isLocalDevHost } from '../config/appConfig';

const DEV_API_KEY_STORAGE = 'shortmaker_dev_gemini_key';

export function getActiveGeminiApiKey(): string {
  const cfg = getRuntimeConfig();
  if (cfg.devApiKey) return cfg.devApiKey.trim();
  if (isLocalDevHost()) {
    try {
      return (window.sessionStorage.getItem(DEV_API_KEY_STORAGE) || '').trim();
    } catch {
      return '';
    }
  }
  // Inside Gemini Canvas, empty apiKey "" is automatically injected by Canvas proxy
  return '';
}

export function setLocalDevGeminiApiKey(key: string): void {
  try {
    if (key.trim()) {
      window.sessionStorage.setItem(DEV_API_KEY_STORAGE, key.trim());
    } else {
      window.sessionStorage.removeItem(DEV_API_KEY_STORAGE);
    }
  } catch {
    // ignore
  }
}

export function isCanvasAuthEnvironment(): boolean {
  return !isLocalDevHost();
}

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callGeminiGenerateContent(
  models: readonly string[],
  body: Record<string, unknown>,
  options?: { maxRetries?: number; fetchImpl?: typeof fetch; apiKey?: string }
): Promise<{ data: GeminiGenerateResponse; modelUsed: string }> {
  const apiKey = options?.apiKey ?? getActiveGeminiApiKey();
  const doFetch = options?.fetchImpl ?? fetch;
  const maxRetries = options?.maxRetries ?? 3;

  let lastError: Error | null = null;

  for (const model of models) {
    const url = `${APP_CONFIG.geminiBaseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await doFetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (res.ok) {
          const json = (await res.json()) as GeminiGenerateResponse;
          return { data: json, modelUsed: model };
        }

        const errText = await res.text().catch(() => '');

        if (res.status === 404) {
          lastError = new Error(`Model ${model} tidak tersedia (404).`);
          break;
        }

        if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
          const delayMs = 950 * Math.pow(2, attempt) + Math.floor(Math.random() * 260);
          await sleep(delayMs);
          continue;
        }

        if (res.status === 401 || res.status === 403) {
          throw new Error(
            isLocalDevHost() && !apiKey
              ? 'Di localhost, masukkan Gemini API Key sementara lewat tombol "Dev Key" di header, atau buka lewat Gemini Canvas.'
              : `Akses Gemini AI ditolak (HTTP ${res.status}). Pastikan dibuka melalui Gemini Canvas.`
          );
        }

        lastError = new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 220)}`);
        break;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < maxRetries && !lastError.message.includes('Akses Gemini AI ditolak')) {
          await sleep(800 * Math.pow(2, attempt));
          continue;
        }
        break;
      }
    }
  }

  throw lastError ?? new Error('Gagal menghubungi Gemini AI setelah beberapa percobaan.');
}

export function extractTextFromGemini(data: GeminiGenerateResponse): string {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  return parts
    .map((p) => p.text ?? '')
    .join('\n')
    .trim();
}

export function parseJsonLoose<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Attempt extracting outermost JSON object or array
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj) {
      return JSON.parse(cleaned.slice(firstObj, lastObj + 1)) as T;
    }
    const firstArr = cleaned.indexOf('[');
    const lastArr = cleaned.lastIndexOf(']');
    if (firstArr !== -1 && lastArr > firstArr) {
      return JSON.parse(cleaned.slice(firstArr, lastArr + 1)) as T;
    }
    throw new Error('Respons AI tidak mengandung JSON valid.');
  }
}

export async function callGeminiJson<T>(
  prompt: string,
  options?: {
    systemInstruction?: string;
    temperature?: number;
    imageBase64?: { mimeType: string; data: string };
    models?: readonly string[];
  }
): Promise<{ result: T; modelUsed: string }> {
  const parts: GeminiPart[] = [{ text: prompt }];
  if (options?.imageBase64) {
    parts.push({
      inlineData: {
        mimeType: options.imageBase64.mimeType,
        data: options.imageBase64.data,
      },
    });
  }

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: options?.temperature ?? 0.65,
      responseMimeType: 'application/json',
    },
  };

  if (options?.systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: options.systemInstruction }],
    };
  }

  const { data, modelUsed } = await callGeminiGenerateContent(
    options?.models ?? APP_CONFIG.models.text,
    body
  );

  const rawText = extractTextFromGemini(data);
  if (!rawText) {
    throw new Error('Gemini mengembalikan respons teks kosong.');
  }

  return {
    result: parseJsonLoose<T>(rawText),
    modelUsed,
  };
}

/**
 * Fallback image generation via Imagen 3 (`:predict`) inside Gemini Canvas when
 * Gemini inline image generation is throttled or unavailable.
 */
export async function callImagenPredict(
  prompt: string,
  options?: { aspectRatio?: '1:1' | '3:4' | '4:3' | '9:16' | '16:9'; fetchImpl?: typeof fetch; apiKey?: string }
): Promise<{ base64: string; mimeType: string; modelUsed: string }> {
  const apiKey = options?.apiKey ?? getActiveGeminiApiKey();
  const doFetch = options?.fetchImpl ?? fetch;
  const model = APP_CONFIG.models.imagenFallback;
  const url = `${APP_CONFIG.geminiBaseUrl}/models/${encodeURIComponent(model)}:predict?key=${encodeURIComponent(apiKey)}`;

  const res = await doFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instances: [{ prompt }],
      parameters: {
        sampleCount: 1,
        aspectRatio: options?.aspectRatio ?? '4:3',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Imagen fallback HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const json = (await res.json()) as {
    predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
  };
  const pred = json.predictions?.[0];
  if (!pred?.bytesBase64Encoded) {
    throw new Error('Imagen tidak mengembalikan data gambar.');
  }

  return {
    base64: pred.bytesBase64Encoded,
    mimeType: pred.mimeType || 'image/png',
    modelUsed: model,
  };
}
