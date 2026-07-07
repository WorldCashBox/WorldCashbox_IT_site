import type { ArticleSection } from '@/lib/articles';

export interface TocItem {
  id: string;
  title: string;
  level: 2 | 3;
}

export function slugifyHeading(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');

  return base || 'section';
}

export function buildArticleToc(sections: readonly ArticleSection[]): TocItem[] {
  const used = new Set<string>();
  const items: TocItem[] = [];

  for (const section of sections) {
    if (section.type !== 'h2' && section.type !== 'h3') continue;

    const title = typeof section.content === 'string' ? section.content.trim() : '';
    if (!title) continue;

    const base = slugifyHeading(title);
    let id = base;
    let suffix = 2;

    while (used.has(id)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }

    used.add(id);
    items.push({ id, title, level: section.type === 'h2' ? 2 : 3 });
  }

  return items;
}
