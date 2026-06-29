/** Одноразовый гид Александры по чипам направлений в hero (главная). */
export const HERO_GUIDE = {
  storageKey: 'wcb-hero-directions-guide-v2',
  idleLine: 'С чего начнём? Выберите направление — подскажу подробнее',
  introLine: 'Подскажу, с чего начать — смотрите на подсветку',
  audioFile: 'directions',
  startDelayMs: 2800,
  leadCta: {
    label: 'Обсудить задачу',
    href: '#lead',
    note: 'Первая консультация бесплатно',
    showAtMs: 4200,
  },
  fallbackCta: {
    label: 'Обсудить задачу',
    href: '#lead',
    prompt: 'Не знаете, что выбрать?',
  },
  /** На мобилке скрываем два направления — показываем ссылку «Ещё услуги». */
  mobileHiddenChips: ['development', 'integrations'] as const,
  /** Три ключевых направления — не все 7, чтобы не перегружать. */
  highlights: [
    {
      chip: 'crm',
      line: 'CRM — порядок в лидах, без Excel и потерь',
      atMs: 2200,
      durationMs: 1800,
    },
    {
      chip: 'bitrix24',
      line: 'Bitrix24 под ключ — не коробка на полку',
      atMs: 4200,
      durationMs: 1800,
    },
    {
      chip: 'ai',
      line: 'ИИ-ассистент для ваших клиентов — как я',
      atMs: 6200,
      durationMs: 2000,
    },
  ],
} as const;

export type HeroGuideHighlight = (typeof HERO_GUIDE.highlights)[number];

export const HERO_DIRECTIONS_EVENTS = {
  highlight: 'wcb:hero-directions-highlight',
  guideStart: 'wcb:hero-directions-guide-start',
  guideEnd: 'wcb:hero-directions-guide-end',
} as const;
