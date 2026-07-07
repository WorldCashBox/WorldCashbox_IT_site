import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Article } from '@/lib/articles';

const articlesDir = join(process.cwd(), 'data', 'articles');

async function readArticleFile(fileName: string): Promise<Article | null> {
  try {
    const content = await readFile(join(articlesDir, fileName), 'utf-8');
    const article = JSON.parse(content) as Article;
    if (!article?.slug || !article?.title) return null;
    return article;
  } catch {
    return null;
  }
}

export async function getArticlesServer(): Promise<Article[]> {
  try {
    const files = await readdir(articlesDir);
    const jsonFiles = files.filter((file) => file.endsWith('.json'));
    const articles = await Promise.all(jsonFiles.map((file) => readArticleFile(file)));
    return articles
      .filter((article): article is Article => article !== null)
      .sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
      );
  } catch {
    return [];
  }
}

export async function getArticleBySlugServer(slug: string): Promise<Article | null> {
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  return readArticleFile(`${slug}.json`);
}
