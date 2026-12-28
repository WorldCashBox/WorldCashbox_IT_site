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

const REGION_GEO: Record<string, { region: string; placename: string; position: string; icbm: string }> = {
  vladivostok: { region: 'RU-PRI', placename: 'Владивосток', position: '43.115542;131.885494', icbm: '43.115542, 131.885494' },
  khabarovsk: { region: 'RU-KHA', placename: 'Хабаровск', position: '48.482700;135.083800', icbm: '48.482700, 135.083800' },
  blagoveshchensk: { region: 'RU-AMU', placename: 'Благовещенск', position: '50.290700;127.527200', icbm: '50.290700, 127.527200' },
  novosibirsk: { region: 'RU-NVS', placename: 'Новосибирск', position: '55.008400;82.935700', icbm: '55.008400, 82.935700' },
  krasnoyarsk: { region: 'RU-KYA', placename: 'Красноярск', position: '56.015300;92.893200', icbm: '56.015300, 92.893200' },
  irkutsk: { region: 'RU-IRK', placename: 'Иркутск', position: '52.287000;104.305000', icbm: '52.287000, 104.305000' },
  omsk: { region: 'RU-OMS', placename: 'Омск', position: '54.988500;73.324200', icbm: '54.988500, 73.324200' },
  ekaterinburg: { region: 'RU-SVE', placename: 'Екатеринбург', position: '56.838900;60.605700', icbm: '56.838900, 60.605700' },
  perm: { region: 'RU-PER', placename: 'Пермь', position: '58.010500;56.250200', icbm: '58.010500, 56.250200' },
};

function seoPathname(pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/';
  return path.endsWith('.html') ? path.slice(0, -'.html'.length) || '/' : path;
}

export function resolveSeoGeo(pathname: string) {
  const slug = seoPathname(pathname).split('/').filter(Boolean);
  if (slug[0] === 'regions' && slug[1] && REGION_GEO[slug[1]]) {
    return REGION_GEO[slug[1]];
  }
  return SEO_GEO;
}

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
    name: 'Услуги Цифробокс',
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
    alternateName: ['WorldCashbox', 'WorldCashbox Digital'],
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
