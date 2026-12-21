import type { ArtDirectionSpec, StyleFamilyId } from '../types/motion';

export const STYLE_FAMILIES: Record<StyleFamilyId, ArtDirectionSpec> = {
  editorial_paper: {
    styleFamily: 'editorial_paper',
    styleName: 'Editorial Paper & Vox',
    moodKeywords: ['investigative', 'tactile', 'journalistic'],
    isDarkTheme: false,
    palette: {
      bgBase: '#F4EFE6',
      bgSecondary: '#E7DFD1',
      surface: '#FFFDF8',
      surfaceBorder: '#1E1B18',
      primary: '#D9381E',
      secondary: '#1D4ED8',
      accent: '#FACC15',
      danger: '#DC2626',
      success: '#15803D',
      textPrimary: '#161412',
      textMuted: '#57534E',
      captionFill: '#FFFFFF',
      captionActiveFill: '#161412',
      captionActiveBg: '#FACC15',
      captionStroke: '#161412',
    },
    fonts: {
      display: 'Instrument Serif',
      body: 'Plus Jakarta Sans',
      mono: 'JetBrains Mono',
      handwriting: 'Caveat',
    },
    backgroundMotion: 'editorial_paper_grain',
    preferredTransitions: ['whip_left', 'diagonal_wipe', 'parallax_slide', 'color_curtain'],
    signatureMove: 'Animated yellow highlighter sweep + crisp paper stamp snaps',
  },

  dark_keynote: {
    styleFamily: 'dark_keynote',
    styleName: 'Dark Studio Keynote',
    moodKeywords: ['sleek', 'cinematic', 'authoritative'],
    isDarkTheme: true,
    palette: {
      bgBase: '#070B14',
      bgSecondary: '#111A2E',
      surface: '#111827',
      surfaceBorder: '#2A3956',
      primary: '#38BDF8',
      secondary: '#818CF8',
      accent: '#F59E0B',
      danger: '#F43F5E',
      success: '#10B981',
      textPrimary: '#F8FAFC',
      textMuted: '#94A3B8',
      captionFill: '#F8FAFC',
      captionActiveFill: '#070B14',
      captionActiveBg: '#38BDF8',
      captionStroke: '#020617',
    },
    fonts: {
      display: 'Syne',
      body: 'Plus Jakarta Sans',
      mono: 'JetBrains Mono',
      handwriting: 'Caveat',
    },
    backgroundMotion: 'dark_keynote',
    preferredTransitions: ['push_through', 'whip_up', 'split_shutter', 'pull_reveal'],
    signatureMove: 'Volumetric studio beam sweep + spring push-through zooms',
  },

  poster_colorblock: {
    styleFamily: 'poster_colorblock',
    styleName: 'Poster Color-Block',
    moodKeywords: ['punchy', 'kinetic', 'high-energy'],
    isDarkTheme: true,
    palette: {
      bgBase: '#121212',
      bgSecondary: '#1E1E24',
      surface: '#1B1B22',
      surfaceBorder: '#FF4D00',
      primary: '#FF4D00',
      secondary: '#00E5FF',
      accent: '#FFE600',
      danger: '#FF2E63',
      success: '#00E676',
      textPrimary: '#FFFFFF',
      textMuted: '#D4D4D8',
      captionFill: '#FFFFFF',
      captionActiveFill: '#121212',
      captionActiveBg: '#FFE600',
      captionStroke: '#000000',
    },
    fonts: {
      display: 'Barlow Condensed',
      body: 'Space Grotesk',
      mono: 'JetBrains Mono',
      handwriting: 'Caveat',
    },
    backgroundMotion: 'poster_colorblock',
    preferredTransitions: ['color_curtain', 'hard_punch', 'whip_right', 'diagonal_wipe'],
    signatureMove: 'Oversized condensed slam typography + solid color curtain wipes',
  },

  flat_vibrant: {
    styleFamily: 'flat_vibrant',
    styleName: 'Flat Vibrant Explainer',
    moodKeywords: ['playful', 'kurzgesagt', 'vivid'],
    isDarkTheme: true,
    palette: {
      bgBase: '#0E1338',
      bgSecondary: '#1A2159',
      surface: '#1C2566',
      surfaceBorder: '#3B4DB8',
      primary: '#FF6B6B',
      secondary: '#4ECDC4',
      accent: '#FFD166',
      danger: '#EF476F',
      success: '#06D6A0',
      textPrimary: '#FFFFFF',
      textMuted: '#CBD5FF',
      captionFill: '#FFFFFF',
      captionActiveFill: '#0E1338',
      captionActiveBg: '#FFD166',
      captionStroke: '#090C24',
    },
    fonts: {
      display: 'Bricolage Grotesque',
      body: 'Plus Jakarta Sans',
      mono: 'JetBrains Mono',
      handwriting: 'Caveat',
    },
    backgroundMotion: 'flat_vibrant_shapes',
    preferredTransitions: ['iris_circle', 'whip_left', 'parallax_slide', 'push_through'],
    signatureMove: 'Elastic geometric blooms + flat layered parallax cutouts',
  },

  grainy_gradient: {
    styleFamily: 'grainy_gradient',
    styleName: 'Grainy Gradient Future',
    moodKeywords: ['futuristic', 'luminous', 'ai-tech'],
    isDarkTheme: true,
    palette: {
      bgBase: '#090612',
      bgSecondary: '#1B1035',
      surface: '#16112A',
      surfaceBorder: '#433175',
      primary: '#C084FC',
      secondary: '#22D3EE',
      accent: '#FB7185',
      danger: '#F43F5E',
      success: '#34D399',
      textPrimary: '#FAF5FF',
      textMuted: '#C4B5FD',
      captionFill: '#FFFFFF',
      captionActiveFill: '#090612',
      captionActiveBg: '#22D3EE',
      captionStroke: '#090612',
    },
    fonts: {
      display: 'Space Grotesk',
      body: 'Plus Jakarta Sans',
      mono: 'JetBrains Mono',
      handwriting: 'Caveat',
    },
    backgroundMotion: 'grainy_blobs',
    preferredTransitions: ['push_through', 'iris_circle', 'whip_up', 'split_shutter'],
    signatureMove: 'Glowing grainy aurora orbs + glassmorphic depth cards',
  },

  clean_saas: {
    styleFamily: 'clean_saas',
    styleName: 'Clean Light SaaS',
    moodKeywords: ['crisp', 'modern', 'trustworthy'],
    isDarkTheme: false,
    palette: {
      bgBase: '#F7F9FC',
      bgSecondary: '#E8EFF8',
      surface: '#FFFFFF',
      surfaceBorder: '#CBD5E1',
      primary: '#2563EB',
      secondary: '#7C3AED',
      accent: '#0EA5E9',
      danger: '#E11D48',
      success: '#059669',
      textPrimary: '#0F172A',
      textMuted: '#475569',
      captionFill: '#FFFFFF',
      captionActiveFill: '#FFFFFF',
      captionActiveBg: '#2563EB',
      captionStroke: '#0F172A',
    },
    fonts: {
      display: 'Bricolage Grotesque',
      body: 'Plus Jakarta Sans',
      mono: 'JetBrains Mono',
      handwriting: 'Caveat',
    },
    backgroundMotion: 'clean_saas',
    preferredTransitions: ['parallax_slide', 'whip_left', 'pull_reveal', 'split_shutter'],
    signatureMove: 'Silky architectural glass panels + smooth isometric tilt',
  },

  brutalist_mono: {
    styleFamily: 'brutalist_mono',
    styleName: 'Brutalist Swiss Mono',
    moodKeywords: ['sharp', 'technical', 'contrasting'],
    isDarkTheme: false,
    palette: {
      bgBase: '#EFEFEF',
      bgSecondary: '#DFDFDF',
      surface: '#FFFFFF',
      surfaceBorder: '#0A0A0A',
      primary: '#0A0A0A',
      secondary: '#FF3B00',
      accent: '#A3E635',
      danger: '#DC2626',
      success: '#16A34A',
      textPrimary: '#0A0A0A',
      textMuted: '#404040',
      captionFill: '#FFFFFF',
      captionActiveFill: '#0A0A0A',
      captionActiveBg: '#A3E635',
      captionStroke: '#0A0A0A',
    },
    fonts: {
      display: 'Space Grotesk',
      body: 'JetBrains Mono',
      mono: 'JetBrains Mono',
      handwriting: 'Caveat',
    },
    backgroundMotion: 'brutalist_mono',
    preferredTransitions: ['hard_punch', 'split_shutter', 'diagonal_wipe', 'whip_down'],
    signatureMove: 'Hard offset ink shadows + registration grid snaps',
  },

  retro_analog: {
    styleFamily: 'retro_analog',
    styleName: 'Retro Analog CRT',
    moodKeywords: ['nostalgic', 'warm', 'cinematic-tape'],
    isDarkTheme: true,
    palette: {
      bgBase: '#181310',
      bgSecondary: '#2A201A',
      surface: '#241C17',
      surfaceBorder: '#6B4F3B',
      primary: '#F59E0B',
      secondary: '#14B8A6',
      accent: '#FB7185',
      danger: '#EF4444',
      success: '#22C55E',
      textPrimary: '#FEF3C7',
      textMuted: '#D6C2A8',
      captionFill: '#FEF3C7',
      captionActiveFill: '#181310',
      captionActiveBg: '#F59E0B',
      captionStroke: '#0D0907',
    },
    fonts: {
      display: 'Barlow Condensed',
      body: 'Space Grotesk',
      mono: 'JetBrains Mono',
      handwriting: 'Caveat',
    },
    backgroundMotion: 'retro_analog',
    preferredTransitions: ['whip_right', 'hard_punch', 'color_curtain', 'pull_reveal'],
    signatureMove: 'Warm analog scanlines + tactile tape punch cuts',
  },
};

export const STYLE_FAMILY_LIST: ArtDirectionSpec[] = Object.values(STYLE_FAMILIES);

const HISTORY_KEY = 'shortmaker_style_history_v1';

export function getRecentStyleHistory(): StyleFamilyId[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is StyleFamilyId => id in STYLE_FAMILIES).slice(-5);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function recordStyleHistory(styleId: StyleFamilyId): void {
  try {
    const prev = getRecentStyleHistory();
    const next = [...prev, styleId].slice(-5);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function cloneStyleFamily(id: StyleFamilyId): ArtDirectionSpec {
  const base = STYLE_FAMILIES[id] ?? STYLE_FAMILIES.dark_keynote;
  return {
    ...base,
    moodKeywords: [...base.moodKeywords],
    palette: { ...base.palette },
    fonts: { ...base.fonts },
    preferredTransitions: [...base.preferredTransitions],
  };
}
