import { SITE } from '@/data/site';

const CHILD_SITEMAPS = [`${SITE.url}/sitemap-0.xml`, `${SITE.url}/sitemap-articles.xml`] as const;

export function buildSitemapIndexResponse(): Response {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${CHILD_SITEMAPS.map(
  (loc) => `  <sitemap>
    <loc>${loc}</loc>
  </sitemap>`,
).join('\n')}
</sitemapindex>`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
