/** Блок отзывов на главной — как в виджете 2ГИС: 2 бейджа + 2 карточки */

export const REVIEWS_2GIS_URL =
  'https://2gis.ru/vladivostok/firm/70000001030029102/tab/reviews';

export const REVIEWS_2GIS_WRITE_URL =
  'https://2gis.ru/vladivostok/firm/70000001030029102/tab/reviews/addreview';

export const REVIEWS_YANDEX_URL = 'https://yandex.ru/maps/org/worldcashbox/236697346646/';

export const REVIEW_BADGES = [
  {
    id: '2gis',
    title: 'Оценка в 2ГИС',
    actionLabel: 'Оставить отзыв',
    actionHref: REVIEWS_2GIS_WRITE_URL,
    rating: '4,9',
    stars: 5,
    href: REVIEWS_2GIS_URL,
  },
  {
    id: 'yandex',
    title: 'Рейтинг организации в Яндексе',
    actionLabel: null,
    actionHref: null,
    rating: '4,0',
    stars: 4,
    href: REVIEWS_YANDEX_URL,
  },
] as const;

export const REVIEW_CARDS = [
  {
    author: 'Елена П',
    source: '2ГИС',
    date: '1 декабря',
    stars: 5,
    text: 'Обратились в компанию с запросом по кассе, все сделали быстро, профессионально. Рекомендую от души',
  },
  {
    author: 'Анастасия Новоселова',
    source: '2ГИС',
    date: '17 ноября',
    stars: 5,
    text: 'Осталась довольна работой ребят,всё предельно ясно объяснили,решили 🤝 Спасибо.',
  },
] as const;
