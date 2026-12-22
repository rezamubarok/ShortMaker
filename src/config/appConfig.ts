import type { DurationPreset, LanguageCode } from '../types/motion';

export interface ShortMakerRuntimeConfig {
  version: string;
  brandName: string;
  devApiKey?: string;
}

declare global {
  interface Window {
    __SHORTMAKER_CONFIG__?: Partial<ShortMakerRuntimeConfig>;
    ShortMakerMount?: (container?: HTMLElement | null) => void;
  }
}

export const STAGE_BOUNDS = {
  width: 1080,
  height: 1920,
  // Upper Primary Motion Graphics Stage with generous bottom clearance so zoom/transitions never clip harshly!
  motionX: 60,
  motionY: 145,
  motionW: 960,
  motionH: 1040,
  motionCenterX: 540,
  motionCenterY: 665,
  // Lower-Middle Bold Karaoke Caption Band (clear of right-side TikTok/Shorts buttons & bottom bar)
  captionX: 64,
  captionY: 1320,
  captionW: 836,
  captionH: 240,
  captionCenterX: 482,
  captionCenterY: 1435,
} as const;

export const DURATION_PRESETS: Record<
  DurationPreset,
  {
    label: string;
    rangeLabel: string;
    minSec: number;
    maxSec: number;
    minScenes: number;
    maxScenes: number;
    targetWordsId: [number, number];
    targetWordsEn: [number, number];
  }
> = {
  quick: {
    label: 'Quick',
    rangeLabel: '15–20 dtk',
    minSec: 14,
    maxSec: 21,
    minScenes: 4,
    maxScenes: 5,
    targetWordsId: [34, 48],
    targetWordsEn: [38, 54],
  },
  standard: {
    label: 'Standard',
    rangeLabel: '25–35 dtk',
    minSec: 23,
    maxSec: 38,
    minScenes: 6,
    maxScenes: 8,
    targetWordsId: [58, 86],
    targetWordsEn: [65, 95],
  },
  deep: {
    label: 'Deep',
    rangeLabel: '45–60 dtk',
    minSec: 42,
    maxSec: 62,
    minScenes: 9,
    maxScenes: 12,
    targetWordsId: [105, 145],
    targetWordsEn: [115, 160],
  },
};

export const APP_CONFIG = {
  brandName: 'ShortMaker',
  version: '1.3.0',
  geminiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  models: {
    text: ['gemini-2.5-flash-preview-09-2025', 'gemini-2.5-flash'],
    vision: ['gemini-2.5-flash-preview-09-2025', 'gemini-2.5-flash'],
    tts: ['gemini-2.5-flash-preview-tts'],
    image: ['gemini-2.5-flash-image-preview', 'gemini-2.0-flash-exp-image-generation'],
    imagenFallback: 'imagen-3.0-generate-002',
  },
  tts: {
    rawSampleRate: 24000,
    outputSampleRate: 48000,
    voices: ['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Zephyr', 'Orus'] as const,
  },
  video: {
    width: 1080,
    height: 1920,
    bitrate30: 7_500_000,
    bitrate60: 11_500_000,
    audioBitrate: 160_000,
    transitionDurationSec: 0.38,
  },
  quickPrompts: {
    id: [
      'Kenapa tidur kurang dari 6 jam diam-diam merusak fokus dan daya ingat otak',
      'Strategi compound interest: beda nabung Rp500rb di umur 20 vs umur 30',
      'Perbandingan arsitektur chip AI vs CPU biasa, kenapa GPU menang telak?',
      '3 jebakan psikologi harga di aplikasi belanja yang bikin kita sering impulsif',
    ],
    en: [
      'Why sleeping under 6 hours silently destroys focus and working memory',
      'How Nvidia became a $3 trillion company while everyone else missed the shift',
      'The 3 pricing psychology tricks apps use to make you upgrade instantly',
      'Compound interest math: investing $200/month at age 22 vs age 32',
    ],
  } as Record<LanguageCode, string[]>,
} as const;

export function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '';
}

export function getRuntimeConfig(): ShortMakerRuntimeConfig {
  const injected =
    typeof window !== 'undefined' && isLocalDevHost()
      ? window.__SHORTMAKER_CONFIG__ ?? {}
      : {};
  return {
    version: APP_CONFIG.version,
    brandName: APP_CONFIG.brandName,
    devApiKey: injected.devApiKey || '',
  };
}
