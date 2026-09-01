export const prerender = false;

import { buildSitemapIndexResponse } from '@/lib/sitemap-index';

export async function GET() {
  return buildSitemapIndexResponse();
}
