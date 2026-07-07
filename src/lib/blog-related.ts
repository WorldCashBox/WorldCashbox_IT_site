import type { Article } from '@/lib/articles';

function keywordOverlap(a: Article, b: Article): number {
  const set = new Set(a.keywords.map((k) => k.toLowerCase()));
  return b.keywords.filter((k) => set.has(k.toLowerCase())).length;
}

/** Подбор статей по пересечению тегов, затем по дате публикации. */
export function getRelatedArticles(
  articles: readonly Article[],
  currentSlug: string,
  limit = 3,
): Article[] {
  const current = articles.find((a) => a.slug === currentSlug);
  const pool = articles.filter((a) => a.slug !== currentSlug);

  if (pool.length === 0) return [];

  if (!current || current.keywords.length === 0) {
    return pool.slice(0, limit);
  }

  return pool
    .map((article) => ({
      article,
      score: keywordOverlap(current, article),
      publishedAt: new Date(article.publishedAt).getTime(),
    }))
    .sort((a, b) => b.score - a.score || b.publishedAt - a.publishedAt)
    .slice(0, limit)
    .map(({ article }) => article);
}
