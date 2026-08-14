export interface FaqItem {
  question: string;
  answer: string;
}

export interface ArticleCoverImage {
  src: string;
  alt?: string;
  focus?: { x: number; y: number };
}

export function coverObjectPosition(cover?: ArticleCoverImage | null): string | undefined {
  const x = cover?.focus?.x;
  const y = cover?.focus?.y;
  if (typeof x !== 'number' && typeof y !== 'number') return undefined;
  const fx = typeof x === 'number' && Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : 50;
  const fy = typeof y === 'number' && Number.isFinite(y) ? Math.min(100, Math.max(0, y)) : 50;
  return `${fx}% ${fy}%`;
}

export interface ArticleSection {
  type: 'p' | 'h2' | 'h3' | 'ul' | 'image';
  content?: string | string[];
  src?: string;
  alt?: string;
  caption?: string;
}

export interface Article {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt: string;
  keywords: string[];
  sections: ArticleSection[];
  faq?: FaqItem[];
  coverImage?: ArticleCoverImage;
  /** Кастомная OG-картинка (URL или путь). Иначе — coverImage или /blog/og/{slug} */
  ogImage?: string;
}
