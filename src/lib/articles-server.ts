import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Article } from '@/lib/articles';

const articlesDir = join(process.cwd(), 'data', 'articles');

async function readArticleFile(fileName: string): Promise<Article | null> {
  try {
    const content = await readFile(join(articlesDir, fileName), 'utf-8');
    const raw = JSON.parse(content) as Partial<Article>;
    if (!raw?.slug || !raw?.title || typeof raw.description !== 'string') return null;

    const sections = Array.isArray(raw.sections) ? raw.sections : [];
    const keywords = Array.isArray(raw.keywords) ? raw.keywords.filter((k) => typeof k === 'string') : [];
    const faq = Array.isArray(raw.faq) ? raw.faq : undefined;

    const coverRaw = raw.coverImage as {
      src?: unknown;
      alt?: unknown;
      focus?: { x?: unknown; y?: unknown; zoom?: unknown };
    } | undefined;
    const coverSrc = typeof coverRaw?.src === 'string' ? coverRaw.src.trim() : '';
    const coverFocus = coverRaw?.focus;
    const focusX = typeof coverFocus?.x === 'number' ? coverFocus.x : undefined;
    const focusY = typeof coverFocus?.y === 'number' ? coverFocus.y : undefined;
    const focusZoom =
      typeof coverFocus?.zoom === 'number' && Number.isFinite(coverFocus.zoom)
        ? Math.min(3, Math.max(1, coverFocus.zoom))
        : undefined;

    return {
      slug: raw.slug,
      title: raw.title,
      description: raw.description,
      publishedAt: raw.publishedAt ?? new Date().toISOString().slice(0, 10),
      updatedAt: raw.updatedAt ?? raw.publishedAt ?? new Date().toISOString().slice(0, 10),
      keywords,
      sections,
      faq,
      coverImage: coverSrc
        ? {
            src: coverSrc,
            alt: typeof coverRaw?.alt === 'string' ? coverRaw.alt : undefined,
            ...(focusX !== undefined || focusY !== undefined || focusZoom !== undefined
              ? {
                  focus: {
                    x: focusX ?? 50,
                    y: focusY ?? 50,
                    ...(focusZoom !== undefined ? { zoom: focusZoom } : {}),
                  },
                }
              : {}),
          }
        : undefined,
      ogImage: typeof raw.ogImage === 'string' && raw.ogImage.trim() ? raw.ogImage.trim() : undefined,
    };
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
