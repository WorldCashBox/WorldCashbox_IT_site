import { LANDING_PAGES } from '@/data/landings';
import { INDUSTRY_PAGES } from '@/data/industries';
import { REGION_PAGES } from '@/data/regions';
import { SITE } from '@/data/site';

/** Темы для schema.org knowsAbout — покрывают кластеры поисковых запросов */
export const SEO_KNOWS_ABOUT = [
  'Внедрение CRM',
  'Bitrix24',
  'amoCRM',
  'Интеграция 1С',
  'Разработка сайтов',
  'Чат-боты Telegram',
  'ИИ-ассистенты',
  'Автоматизация бизнеса',
  'Товароучёт',
  'Маркировка Честный знак',
  'Разработка ПО на заказ',
  'CRM для малого бизнеса',
] as const;

/** Гео-мета для Яндекса и локального поиска */
export const SEO_GEO = {
  region: 'RU-PRI',
  placename: 'Владивосток',
  position: '43.115542;131.885494',
  icbm: '43.115542, 131.885494',
} as const;

export type SeoDirectoryGroup = {
  title: string;
  description: string;
  links: readonly { href: string; label: string }[];
};

/** Видимый каталог направлений — перелинковка под длинный хвост запросов */
export function getSeoDirectoryGroups(): SeoDirectoryGroup[] {
  const services = Object.values(LANDING_PAGES).map((page) => ({
    href: `/services/${page.slug}`,
    label: page.navLabel,
  }));

  const industries = Object.values(INDUSTRY_PAGES).map((page) => ({
    href: `/industries/${page.slug}`,
    label: page.navLabel,
  }));

  const regions = Object.values(REGION_PAGES).map((page) => ({
    href: `/regions/${page.slug}`,
    label: page.navLabel,
  }));

  return [
    {
      title: 'Услуги',
      description: 'CRM, разработка, сайты, боты, ИИ и интеграции',
      links: services,
    },
    {
      title: 'Отрасли',
      description: 'Решения под нишу бизнеса',
      links: industries,
    },
    {
      title: 'Города',
      description: 'Работаем по России, офисы во Владивостоке и Перми',
      links: regions,
    },
  ];
}

export function buildOfferCatalogSchema() {
  return {
    '@type': 'OfferCatalog',
    name: 'Услуги WorldCashbox Digital',
    itemListElement: Object.values(LANDING_PAGES).map((page, index) => ({
      '@type': 'OfferCatalog',
      name: page.schemaServiceType,
      url: `${SITE.url}/services/${page.slug}`,
      position: index + 1,
    })),
  };
}

export function buildWebSiteSchema() {
  return {
    '@type': 'WebSite',
    '@id': `${SITE.url}/#website`,
    url: SITE.url,
    name: SITE.name,
    description: SITE.description,
    inLanguage: 'ru-RU',
    publisher: { '@id': `${SITE.url}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE.url}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildOrganizationSchema() {
  return {
    '@type': 'Organization',
    '@id': `${SITE.url}/#organization`,
    name: SITE.name,
    url: SITE.url,
    logo: new URL('/favicon.png', SITE.url).href,
    email: SITE.email,
    telephone: SITE.phone,
    parentOrganization: {
      '@type': 'Organization',
      name: SITE.parentBrand.name,
      url: SITE.parentBrand.url,
    },
    ...(SITE.sameAs.length > 0 ? { sameAs: [...SITE.sameAs] } : {}),
  };
}

export function buildItemListSchema(
  name: string,
  items: readonly { name: string; url: string }[],
) {
  return {
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: item.url,
    })),
  };
}
