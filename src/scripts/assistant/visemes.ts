export type Mood = 'happy' | 'neutral' | 'thinking';

export const VISEME_MAP: Record<string, string> = {
  A: 'viseme_PP',
  B: 'viseme_kk',
  C: 'viseme_I',
  D: 'viseme_AA',
  E: 'viseme_O',
  F: 'viseme_U',
  G: 'viseme_FF',
  H: 'viseme_TH',
  X: 'viseme_PP',
};

export const ALL_VISEMES = [...new Set(Object.values(VISEME_MAP))];

export interface LipSyncData {
  metadata: { soundFile: string; duration: number };
  mouthCues: { start: number; end: number; value: string }[];
}

export const MOOD_TARGETS: Record<Mood, { targets: Record<string, number> }> = {
  happy: {
    targets: { mouthSmile: 0.45, browInnerUp: 0.25 },
  },
  thinking: {
    targets: { browDownLeft: 0.35, browDownRight: 0.35, mouthPucker: 0.1 },
  },
  neutral: {
    targets: {},
  },
};
