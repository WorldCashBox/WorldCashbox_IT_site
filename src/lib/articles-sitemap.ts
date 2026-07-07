import { getArticlesServer } from '@/lib/articles-server';
import { SITE } from '@/data/site';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toLastmod(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  return date.toISOString().slice(0, 10);
}

export async function buildArticlesSitemapResponse(): Promise<Response> {
  const articles = await getArticlesServer();
  const latestArticleDate = articles[0]?.updatedAt ?? articles[0]?.publishedAt;

  const urls = [
    {
      loc: `${SITE.url}/blog`,
      lastmod: latestArticleDate ? toLastmod(latestArticleDate) : toLastmod(new Date().toISOString()),
    },
    ...articles.map((article) => ({
      loc: `${SITE.url}/blog/${article.slug}`,
      lastmod: toLastmod(article.updatedAt || article.publishedAt),
    })),
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <lastmod>${entry.lastmod}</lastmod>
  </url>`,
  )
  .join('\n')}
</urlset>`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
