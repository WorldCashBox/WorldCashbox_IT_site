export const prerender = false;

import { buildArticlesSitemapResponse } from '@/lib/articles-sitemap';

export async function GET() {
  return buildArticlesSitemapResponse();
}
