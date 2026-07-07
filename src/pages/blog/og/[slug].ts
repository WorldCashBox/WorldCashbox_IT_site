export const prerender = false;

import { getArticleBySlugServer } from '@/lib/articles-server';
import { renderArticleOgSvg } from '@/lib/article-og';

export async function GET({ params }: { params: { slug?: string } }) {
  const slug = params.slug;
  if (!slug) {
    return new Response('Not found', { status: 404 });
  }

  const article = await getArticleBySlugServer(slug);
  if (!article) {
    return new Response('Not found', { status: 404 });
  }

  const svg = renderArticleOgSvg(article);

  return new Response(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
    },
  });
}
