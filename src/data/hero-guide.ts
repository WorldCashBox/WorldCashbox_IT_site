/** Одноразовый гид Александры по чипам направлений в hero (главная). */
export const HERO_GUIDE = {
  storageKey: 'wcb-hero-directions-guide-v2',
  idleLine: 'Выберите направление — подскажу. Повторное нажатие откроет страницу',
  /** Скрытая подсказка для скринридеров и aria-describedby у чипов. */
  navHint:
    'Первое нажатие — подсказка от Александры. Повторное нажатие или ссылка «Подробнее» откроет страницу услуги.',
  chipLinkLabel: 'Подробнее об услуге →',
  introLine: 'Подскажу, с чего начать — смотрите на подсветку',
  /** Автозапуск подсветки чипов и озвучки при первом заходе на главную. */
  autoStartOnFirstVisit: false,
  audioFile: 'directions',
  startDelayMs: 2800,
  leadCta: {
    label: 'Обсудить задачу',
    href: '#lead',
    note: 'Первая консультация бесплатно',
    showAtMs: 4200,
  },
  /** Bento-карточки в hero (остальные — компактные pills). */
  featuredChips: ['crm', 'bitrix24'] as const,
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
  consult: 'wcb:hero-directions-consult',
  consultClear: 'wcb:hero-directions-consult-clear',
} as const;

export type HeroDirectionsConsultDetail = {
  chip: string;
  label: string;
  hint: string;
  href: string;
};

export function heroGuideChipLinkLabel(label: string): string {
  return `Подробнее: ${label} →`;
}
