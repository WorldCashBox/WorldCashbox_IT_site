/** Одноразовый гид Александры по чипам направлений в hero (главная). */
export const HERO_GUIDE = {
  storageKey: 'wcb-hero-directions-guide-v1',
  bubbleText: 'Выберите направление — CRM, сайты или ИИ — подскажу подробнее',
  audioFile: 'directions',
  startDelayMs: 2800,
  /** Три ключевых направления в речи — не все 7, чтобы не перегружать. */
  highlights: [
    { chip: 'crm', atMs: 2200, durationMs: 1700 },
    { chip: 'websites', atMs: 4200, durationMs: 1700 },
    { chip: 'ai', atMs: 6200, durationMs: 2000 },
  ],
} as const;

export type HeroGuideHighlight = (typeof HERO_GUIDE.highlights)[number];

export const HERO_DIRECTIONS_EVENTS = {
  highlight: 'wcb:hero-directions-highlight',
  guideStart: 'wcb:hero-directions-guide-start',
  guideEnd: 'wcb:hero-directions-guide-end',
} as const;
