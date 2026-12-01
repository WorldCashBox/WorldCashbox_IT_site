import type { APIRoute } from 'astro';
import { getArticlesServer } from '@/lib/articles-server';

export const prerender = false;

export const GET: APIRoute = async () => {
  const articles = await getArticlesServer();
  const items = articles
    .filter(({ slug }) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    .slice(0, 4)
    .map(({ slug, title, description }) => ({ href: `/blog/${slug}`, title, description }));
  return new Response(JSON.stringify(items), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};
