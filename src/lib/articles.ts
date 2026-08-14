export interface FaqItem {
  question: string;
  answer: string;
}

export interface ArticleCoverImage {
  src: string;
  alt?: string;
  focus?: { x: number; y: number; zoom?: number };
}

type CoverFocusStyle = {
  objectPosition: string;
  transformOrigin: string;
  transform?: string;
};

function clampPct(value: unknown, fallback = 50): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : fallback;
}

function clampCoverZoom(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(3, Math.max(1, value))
    : 1;
}

export function coverFocusStyle(cover?: ArticleCoverImage | null): CoverFocusStyle | undefined {
  const focus = cover?.focus;
  if (!focus) return undefined;
  const hasPoint = typeof focus.x === 'number' || typeof focus.y === 'number';
  const zoom = clampCoverZoom(focus.zoom);
  if (!hasPoint && zoom <= 1.001) return undefined;
  const origin = `${clampPct(focus.x)}% ${clampPct(focus.y)}%`;
  return {
    objectPosition: origin,
    transformOrigin: origin,
    ...(zoom > 1.001 ? { transform: `scale(${zoom})` } : {}),
  };
}

export function coverObjectPosition(cover?: ArticleCoverImage | null): string | undefined {
  return coverFocusStyle(cover)?.objectPosition;
}

export function coverFocusCss(cover?: ArticleCoverImage | null): string | undefined {
  const style = coverFocusStyle(cover);
  if (!style) return undefined;
  const parts = [`object-position: ${style.objectPosition}`, `transform-origin: ${style.transformOrigin}`];
  if (style.transform) parts.push(`transform: ${style.transform}`);
  return parts.join('; ');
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
