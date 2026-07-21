import type { Article } from '@/lib/articles';
import { SITE } from '@/data/site';

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    } else {
      current = candidate;
    }
  }

  if (lines.length < maxLines && current) {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    return lines.slice(0, maxLines);
  }

  const usedWords = lines.join(' ').split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }

  return lines;
}

export function getArticleOgImagePath(
  article: Pick<Article, 'slug' | 'ogImage' | 'coverImage'>,
): string {
  if (article.ogImage) return article.ogImage;
  if (article.coverImage?.src) return article.coverImage.src;
  return `/blog/og/${article.slug}`;
}

export function getArticleOgImageUrl(
  article: Pick<Article, 'slug' | 'ogImage' | 'coverImage'>,
): string {
  const path = getArticleOgImagePath(article);
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return new URL(path, SITE.url).href;
}

export function renderArticleOgSvg(article: Pick<Article, 'title' | 'description' | 'keywords'>): string {
  const titleLines = wrapLines(article.title, 28, 3);
  const descLines = wrapLines(article.description, 52, 2);
  const tag = article.keywords[0] ?? 'Блог';

  const titleSvg = titleLines
    .map(
      (line, index) =>
        `<tspan x="72" dy="${index === 0 ? '0' : '1.15em'}">${escapeXml(line)}</tspan>`,
    )
    .join('');

  const descSvg = descLines
    .map(
      (line, index) =>
        `<tspan x="72" dy="${index === 0 ? '0' : '1.35em'}">${escapeXml(line)}</tspan>`,
    )
    .join('');

  const titleBlockY = 228;
  const descBlockY = titleBlockY + titleLines.length * 58 + 28;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}" role="img" aria-label="${escapeXml(article.title)}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1a2e05"/>
      <stop offset="55%" stop-color="#14240a"/>
      <stop offset="100%" stop-color="#0b1220"/>
    </linearGradient>
    <radialGradient id="glow" cx="82%" cy="18%" r="48%">
      <stop offset="0%" stop-color="#84cc16" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#84cc16" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#bg)"/>
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#glow)"/>
  <rect x="0" y="0" width="8" height="${OG_HEIGHT}" fill="#84cc16"/>
  <text x="72" y="88" fill="#d9f99d" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="28" font-weight="700" letter-spacing="0.04em">WORLDCASHBOX</text>
  <rect x="72" y="112" width="120" height="4" rx="2" fill="#65a30d"/>
  <rect x="72" y="148" width="132" height="40" rx="20" fill="#84cc16" fill-opacity="0.14" stroke="#a3e635" stroke-opacity="0.35"/>
  <text x="96" y="174" fill="#ecfccb" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="20" font-weight="600">${escapeXml(tag)}</text>
  <text x="72" y="${titleBlockY}" fill="#f8fafc" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="52" font-weight="700" letter-spacing="-0.02em">${titleSvg}</text>
  <text x="72" y="${descBlockY}" fill="#cbd5e1" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="28" font-weight="400">${descSvg}</text>
  <text x="72" y="582" fill="#94a3b8" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="500">digital.worldcashbox.ru/blog</text>
</svg>`;
}

export const ARTICLE_OG_SIZE = { width: OG_WIDTH, height: OG_HEIGHT } as const;
