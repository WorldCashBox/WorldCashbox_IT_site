export const SITE = {
  name: 'Цифробокс',
  title: 'Разработка ПО, CRM Bitrix24 и amoCRM, сайты и автоматизация — Цифробокс',
  description:
    'Цифробокс: внедрение Bitrix24 и amoCRM, разработка сайтов и ПО, боты, ИИ-ассистенты, интеграции с 1С и маркировка. Офисы во Владивостоке и Перми, проекты по всей России.',
  url: 'https://digital.worldcashbox.ru',
  locale: 'ru_RU',
  phone: '+74232799759',
  phoneDisplay: '+7 (423) 279-97-59',
  email: 'vl@worldcashbox.ru',
  address: {
    locality: 'Владивосток',
    street: 'ул. Толстого, 32А',
    region: 'Приморский край',
    country: 'RU',
  },
  areaServed: 'Россия',
  parentBrand: {
    name: 'WorldCashBox',
    url: 'https://worldcashbox.ru/',
  },
  /** Кассы и оборудование — основной сайт */
  localBrand: {
    name: 'WorldCashbox — кассы и оборудование',
    url: 'https://worldcashbox.ru/',
    email: 'vl@worldcashbox.ru',
    office: 'офис 308',
  },
  /** EVOBOX — онлайн-кассы Эвотор */
  evoboxBrand: {
    name: 'EVOBOX',
    url: 'https://evoboxvl.ru/',
  },
  sameAs: [
    'https://worldcashbox.ru/',
    'https://evoboxvl.ru/',
  ],
  verification: {
    google: 'KbUZ9IFmepzouQh6tDMFUzUGZaSRKkBRflDH5HqUMQY',
    /** Яндекс.Вебмастер: digital.worldcashbox.ru */
    yandex: '383d797db1c95971',
    /** Временно: подтверждение Яндекс Дистрибуции — удалить после verify */
    yandexDistribution: '7wzom7p56bxcw21s',
  },
  metrikaId: import.meta.env.PUBLIC_YANDEX_METRIKA_ID ?? '110560112',
  gaMeasurementId: import.meta.env.PUBLIC_GA_MEASUREMENT_ID ?? '',
  ogImage: '/images/og-default.png',
} as const;

export const ASSISTANT = {
  name: 'Александра',
  nameAccusative: 'Александру',
  nameDative: 'Александре',
  nameGenitive: 'Александры',
  nameInstrumental: 'Александрой',
  toggleLabel: 'Спросить у ИИ',
  eyebrow: 'На связи',
  chatIntro: 'Опишите ваш бизнес — Александра поможет вам.',
  inputPlaceholder: 'Опишите бизнес, задачу или задайте вопрос…',
  welcomeFallback:
    'Здравствуйте! Я Александра, AI-консультант Цифробокс на этом сайте. Опишите ваш бизнес — подскажу по CRM, сайтам, срокам и услугам. Для расчёта и связи с менеджером — форма «Оставить заявку» внизу страницы или кнопка «Оставить контакт» здесь.',
  contactCtaLabel: 'Оставить контакт',
  leadCtaNote:
    'Форма связи — внизу страницы, блок «Оставить заявку». Менеджер перезвонит, первая консультация бесплатна.',
} as const;

export const NAV_LINKS = [
  { href: '/services', label: 'Услуги' },
  { href: '/industries', label: 'Отрасли' },
  { href: '/projects/crm', label: 'Кейсы' },
  { href: '/blog', label: 'Блог' },
  { href: '/try', label: 'Попробовать' },
] as const;

/** Якоря главной — только в мобильном меню и футере, не в десктопной шапке */
export const NAV_ANCHOR_LINKS = [
  { href: '/#faq', label: 'FAQ' },
  { href: '/#steps', label: 'Этапы' },
  { href: '/#contact', label: 'Контакты' },
] as const;

/** Плитки мобильного меню (bento-хаб) */
export const MOBILE_MENU_BENTO = [
  {
    href: '/services',
    label: 'Услуги',
    hint: 'CRM, сайты, боты',
    icon: 'layers' as const,
    accent: 'top-right' as const,
  },
  {
    href: '/industries',
    label: 'Отрасли',
    hint: 'Под вашу нишу',
    icon: 'building' as const,
    accent: 'bottom-left' as const,
  },
  {
    href: '/projects/crm',
    label: 'Кейсы',
    hint: 'Результаты клиентов',
    icon: 'folder' as const,
    accent: 'top-left' as const,
  },
  {
    href: '/try',
    label: 'Попробовать',
    hint: 'AI и кейсы CRM',
    icon: 'play' as const,
    accent: 'bottom-right' as const,
  },
] as const;

export const MOBILE_MENU_SECONDARY = [
  { href: '/blog', label: 'Блог', icon: 'book' as const },
  { href: '/#faq', label: 'FAQ', icon: 'help' as const },
  { href: '/#steps', label: 'Этапы', icon: 'steps' as const },
  { href: '/#contact', label: 'Контакты', icon: 'contact' as const },
] as const;

export const FOOTER_ECOSYSTEM = [
  { href: 'https://worldcashbox.ru/', label: 'Кассы и оборудование' },
  { href: 'https://evoboxvl.ru/', label: 'EVOBOX — Эвотор' },
] as const;

export const FOOTER_SECTIONS = [
  {
    title: 'Разделы',
    links: [
      { href: '/services', label: 'Услуги' },
      { href: '/industries', label: 'Отрасли' },
      { href: '/projects/crm', label: 'Кейсы CRM' },
      { href: '/projects/websites', label: 'Проекты сайтов' },
      { href: '/blog', label: 'Блог' },
      { href: '/try', label: 'Попробовать' },
      { href: '/#contact', label: 'Контакты' },
    ],
  },
  {
    title: 'Направления',
    links: [
      { href: '/services/bitrix24', label: 'Битрикс24' },
      { href: '/services/amocrm', label: 'amoCRM' },
      { href: '/services/crm', label: 'CRM под ключ' },
      { href: '/services/websites', label: 'Сайты' },
      { href: '/services/uchet', label: 'Товароучёт' },
      { href: '/services/markirovka', label: 'Маркировка' },
      { href: '/services/1c', label: 'Интеграция 1С' },
      { href: '/services/ai', label: 'ИИ-ассистенты' },
    ],
  },
  {
    title: 'Города',
    links: [
      { href: '/regions', label: 'Все города' },
      { href: '/regions/vladivostok', label: 'Владивосток' },
      { href: '/regions/perm', label: 'Пермь' },
      { href: '/regions/novosibirsk', label: 'Новосибирск' },
      { href: '/regions/ekaterinburg', label: 'Екатеринбург' },
      { href: '/regions/khabarovsk', label: 'Хабаровск' },
    ],
  },
] as const;

export const FOOTER_LEGAL = [
  { href: '/personal-data', label: 'Конфиденциальность' },
  { href: '/privacy', label: 'Политика cookie' },
] as const;

export const PROOF_STATS = [
  { value: '70%', label: 'Быстрее обработка заявок' },
  { value: '4', label: 'Недели типовой запуск' },
  { value: '12+', label: 'Отраслей по России' },
] as const;

export const HERO_DIRECTIONS = [
  { label: 'CRM под вас', href: '/services/crm', hint: 'Воронки, лиды и автоматизация продаж' },
  { label: 'Bitrix24', href: '/services/bitrix24', hint: 'Внедрение и настройка под ключ' },
  { label: 'Разработка', href: '/services/development', hint: 'Веб-приложения и внутренние системы' },
  { label: 'Сайты', href: '/services/websites', hint: 'Лендинги, корпоративные сайты, каталоги' },
  { label: 'Боты', href: '/services/bots', hint: 'Telegram, WhatsApp и чат-боты' },
  { label: 'ИИ', href: '/services/ai', hint: 'Ассистенты, аналитика и автоматизация' },
  { label: 'Интеграции', href: '/services/integrations', hint: '1С, API, платёжки и CRM-связки' },
] as const;

export function heroDirectionId(href: string): string {
  return href.split('/').filter(Boolean).pop() ?? href;
}

/** Плавающие блоки в hero — один ярлык на уникальный URL услуги */
export const MAGNETIC_BOXES = [
  { label: 'CRM', href: '/services/crm' },
  { label: 'Bitrix24', href: '/services/bitrix24' },
  { label: 'amoCRM', href: '/services/amocrm' },
  { label: 'Сайты', href: '/services/websites' },
  { label: 'Боты', href: '/services/bots' },
  { label: 'ИИ', href: '/services/ai' },
  { label: 'Интеграции', href: '/services/integrations' },
  { label: '1С', href: '/services/1c' },
  { label: 'Разработка', href: '/services/development' },
  { label: 'Учёт', href: '/services/uchet' },
  { label: 'Маркировка', href: '/services/markirovka' },
] as const;

/** @deprecated Используйте MAGNETIC_BOXES */
export const MAGNETIC_BOX_LABELS = MAGNETIC_BOXES.map((box) => box.label);

export const SERVICES = [
  {
    id: 'crm',
    href: '/services/crm',
    title: 'CRM под вас',
    description:
      'Внедряем Bitrix24, amoCRM и другие CRM: воронки, роботы, отчётность. Дорабатываем, если коробки не хватает.',
    icon: 'settings' as const,
  },
  {
    id: 'websites',
    href: '/services/websites',
    title: 'Сайты под ключ',
    description:
      'Сами разрабатываем лендинги и корпоративные сайты с формами, аналитикой и связкой с CRM.',
    icon: 'globe' as const,
  },
  {
    id: 'bots',
    href: '/services/bots',
    title: 'Боты',
    description:
      'Telegram, WhatsApp и другие каналы: заявки, уведомления, сценарии продаж — с интеграцией в CRM.',
    icon: 'bot' as const,
  },
  {
    id: 'ai',
    href: '/services/ai',
    title: 'ИИ-ассистенты',
    description:
      'Разрабатываем ИИ-консультантов на сайте, помощников менеджерам и автообработку обращений.',
    icon: 'sparkles' as const,
  },
  {
    id: 'integrations',
    href: '/services/integrations',
    title: 'Интеграции',
    description:
      '1С, телефония, CRM, маркетплейсы и API — проектируем и пишем обмены данных сами.',
    icon: 'puzzle' as const,
  },
  {
    id: 'custom',
    href: '/services/development',
    title: 'Разработка под заказ',
    description:
      'Веб-сервисы, модули, MVP и доработки — полный цикл от ТЗ до поддержки, своей командой.',
    icon: 'code' as const,
  },
] as const;

export const STEPS = [
  {
    number: 1,
    title: 'Разбор задачи',
    description:
      'Созвон, аудит процессов и систем. Фиксируем цели, сроки и что уже работает в компании.',
  },
  {
    number: 2,
    title: 'План и ТЗ',
    description:
      'Схема решения, состав работ и календарь. Согласовываем до первой настройки или строки кода.',
  },
  {
    number: 3,
    title: 'Внедрение',
    description:
      'CRM, разработка, интеграции — одна команда, один контур. Без передачи между подрядчиками.',
  },
  {
    number: 4,
    title: 'Запуск и поддержка',
    description:
      'Обучаем вашу команду, контролируем первые недели, остаёмся на связи после запуска.',
  },
] as const;

export function normalizePath(pathname: string): string {
  const path = pathname.replace(/\/$/, '');
  return path || '/';
}

const LANDING_SECTION_PREFIXES = ['/services/', '/industries/', '/regions/'] as const;

const CONTACT_HUB_PATHS = new Set(['/services', '/industries', '/regions']);

function isLandingDetailPath(path: string): boolean {
  return LANDING_SECTION_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export function hasOnPageContact(pathname: string): boolean {
  const path = normalizePath(pathname);
  return path === '/' || isLandingDetailPath(path) || CONTACT_HUB_PATHS.has(path);
}

export function isNavPageActive(pathname: string, href: string): boolean {
  const path = normalizePath(pathname);

  if (href === '/services') return path === '/services' || path.startsWith('/services/');
  if (href === '/industries') return path === '/industries' || path.startsWith('/industries/');
  if (href === '/regions') return path === '/regions' || path.startsWith('/regions/');
  if (href === '/projects/crm') return path.startsWith('/projects/');
  if (href === '/blog') return path === '/blog' || path.startsWith('/blog/');
  if (href === '/try') return path === '/try' || path.startsWith('/try/');

  return false;
}

/** Визуальная подсветка пункта меню (включая якоря на текущей странице) */
export function isNavLinkHighlighted(pathname: string, href: string): boolean {
  if (isNavPageActive(pathname, href)) return true;

  const path = normalizePath(pathname);
  if (href === '/#faq') return isLandingDetailPath(path);
  if (href === '/#steps') return path === '/' || isLandingDetailPath(path);
  if (href === '/#contact') return hasOnPageContact(pathname);

  return false;
}

/** @deprecated Use isNavPageActive / isNavLinkHighlighted */
export function isNavLinkActive(pathname: string, href: string): boolean {
  return isNavLinkHighlighted(pathname, href);
}

export function resolveNavHref(pathname: string, href: string): string {
  const path = normalizePath(pathname);

  if (href === '/#faq' && isLandingDetailPath(path)) return '#faq';
  if (href === '/#steps' && isLandingDetailPath(path)) return '#steps';
  if (href === '/#contact' && hasOnPageContact(pathname)) return '#contact';

  return href;
}

export function resolveContactHref(pathname: string): string {
  const path = normalizePath(pathname);
  if (path === '/') return '#lead';
  if (hasOnPageContact(pathname)) return '#contact';
  return '/#lead';
}

/** Страницы с noindex / редирект-заглушки — не попадают в sitemap */
export const NOINDEX_PATHS = [
  '/vladivostok',
  '/vladivostok/',
  '/privacy',
  '/privacy/',
  '/search',
  '/search/',
  '/create',
  '/create/',
  '/prototypes',
  '/prototypes/',
  '/prototypes/enterprise-trust',
  '/prototypes/enterprise-trust/',
  '/prototypes/tech-studio',
  '/prototypes/tech-studio/',
  '/prototypes/flagship-fold',
  '/prototypes/flagship-fold/',
] as const;

/** Служебные разделы, которые не должны попадать в sitemap */
export function isSitemapExcludedPath(pathname: string): boolean {
  const raw = pathname.replace(/\/+$/, '') || '/';
  const path = raw.endsWith('.html') ? raw.slice(0, -'.html'.length) || '/' : raw;
  if (NOINDEX_PATHS.some((item) => item.replace(/\/+$/, '') === path)) return true;
  return path.startsWith('/prototypes') || path === '/search' || path === '/create' || path.startsWith('/api');
}

export const REDIRECTS: Record<string, string> = {
  '/vladivostok': '/regions/vladivostok',
  '/vladivostok/': '/regions/vladivostok',
  '/services/iiko': '/services/uchet',
  '/services/iiko/': '/services/uchet',
  '/pustayastranitsa_xduk/': '/projects/websites',
  '/pustayastranitsa_xduk': '/projects/websites',
  '/pustayastranitsa_dvjh/': '/projects/crm',
  '/pustayastranitsa_dvjh': '/projects/crm',
  '/pustayastranitsa_yhen/': '/cases/distributor-stroymaterials',
  '/pustayastranitsa_yhen': '/cases/distributor-stroymaterials',
  '/pustayastranitsa_tjol/': '/cases/beauty-salon',
  '/pustayastranitsa_tjol': '/cases/beauty-salon',
  '/pustayastranitsa_ucbn/': '/cases/electronics-store',
  '/pustayastranitsa_ucbn': '/cases/electronics-store',
  '/pustayastranitsa_ujfg/': '/cases/online-school',
  '/pustayastranitsa_ujfg': '/cases/online-school',
};
