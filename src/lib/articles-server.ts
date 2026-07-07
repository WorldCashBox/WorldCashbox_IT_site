import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Article } from '@/lib/articles';

const articlesDir = join(process.cwd(), 'data', 'articles');

export async function getArticlesServer(): Promise<Article[]> {
  try {
    const files = await readdir(articlesDir);
    const jsonFiles = files.filter((file) => file.endsWith('.json'));
    const articles = await Promise.all(
      jsonFiles.map(async (file) => {
        const content = await readFile(join(articlesDir, file), 'utf-8');
        return JSON.parse(content) as Article;
      }),
    );
    return articles.sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    );
  } catch {
    return [];
  }
}

export async function getArticleBySlugServer(slug: string): Promise<Article | null> {
  try {
    const content = await readFile(join(articlesDir, `${slug}.json`), 'utf-8');
    return JSON.parse(content) as Article;
  } catch {
    return null;
  }
}
