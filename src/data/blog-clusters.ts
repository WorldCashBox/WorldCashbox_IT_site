/** Курируемые кластеры блог ↔ услуги для перелинковки (статьи живут в Content Hub). */

export interface BlogClusterArticle {
  href: string;
  title: string;
  description: string;
  serviceHref?: string;
  serviceLabel?: string;
}

/** Блок на главной — читайте также */
export const HOMEPAGE_BLOG_LINKS: readonly BlogClusterArticle[] = [
  {
    href: '/blog/ii-assistent-dlya-podderzhki-klientov',
    title: 'ИИ-консультант для сайта: с чего начать',
    description: 'Как внедрить консультанта без хайпа и с эскалацией к человеку',
    serviceHref: '/services/ai',
    serviceLabel: 'Услуга: ИИ',
  },
  {
    href: '/blog/razrabotka-korporativnogo-sajta-etapy-i-sroki',
    title: 'Корпоративный сайт: этапы и сроки',
    description: 'Сколько занимает типовой проект и из чего состоит',
    serviceHref: '/services/websites',
    serviceLabel: 'Услуга: Сайты',
  },
  {
    href: '/blog/razrabotka-mvp-mobilnogo-prilozheniya-dlya-biznesa',
    title: 'MVP мобильного приложения',
    description: 'Что входит в первую версию и как оценить срок',
    serviceHref: '/services/development',
    serviceLabel: 'Услуга: Разработка',
  },
  {
    href: '/blog/vnedrenie-bitrix24-dlya-otdela-prodazh',
    title: 'Внедрение Bitrix24 для отдела продаж',
    description: 'Практический сценарий запуска CRM',
    serviceHref: '/services/bitrix24',
    serviceLabel: 'Услуга: Bitrix24',
  },
] as const;

/** Рекомендуемые правки title в Content Hub под спрос Яндекса */
export const CONTENT_HUB_TITLE_UPDATES = [
  {
    slug: 'ii-assistent-dlya-podderzhki-klientov',
    currentHint: 'ИИ-ассистент для поддержки клиентов',
    suggestedTitle: 'ИИ-консультант для сайта: с чего начать',
    suggestedDescription:
      'Как внедрить ИИ-консультанта на сайт: база знаний, эскалация к менеджеру, сроки пилота 2–5 недель. Пример Александры на digital.worldcashbox.ru.',
  },
  {
    slug: 'razrabotka-korporativnogo-sajta-etapy-i-sroki',
    currentHint: 'Разработка корпоративного сайта: этапы и сроки',
    suggestedTitle: 'Сколько по срокам делают корпоративный сайт: этапы',
    suggestedDescription:
      'Этапы и сроки разработки корпоративного сайта: лендинг 2–4 недели, корпоративный 4–10 недель. Что входит в бриф, дизайн и запуск.',
  },
  {
    slug: 'razrabotka-mvp-mobilnogo-prilozheniya-dlya-biznesa',
    currentHint: 'Разработка MVP мобильного приложения',
    suggestedTitle: 'MVP мобильного приложения для бизнеса: сроки и состав',
    suggestedDescription:
      'Что входит в MVP мобильного приложения, типичные сроки 4–10 недель и как не раздуть первую версию.',
  },
] as const;
