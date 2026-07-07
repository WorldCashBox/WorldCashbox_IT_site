export const prerender = false;

import { buildArticlesSitemapResponse } from '@/lib/articles-sitemap';

/** Зеркало /sitemap-articles.xml — доступно через прокси /blog без отдельного nginx location */
export async function GET() {
  return buildArticlesSitemapResponse();
}
