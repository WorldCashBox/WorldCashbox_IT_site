import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.join(__dirname, '..');
const ARTICLES_DIR = path.join(PROJECT_ROOT, 'data', 'articles');

const SECTION_TYPES = new Set(['p', 'h2', 'h3', 'ul', 'image']);

function validateArticle(data) {
  if (!data || typeof data !== 'object') return false;

  const article = data;
  if (typeof article.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug)) return false;
  if (typeof article.title !== 'string' || !article.title.trim()) return false;
  if (typeof article.description !== 'string') return false;
  if (!Array.isArray(article.sections)) return false;

  for (const section of article.sections) {
    if (!section || typeof section !== 'object') return false;
    if (!SECTION_TYPES.has(section.type)) return false;
    if (section.type === 'image') {
      if (typeof section.src !== 'string' || !section.src.trim()) return false;
    } else if (section.type === 'ul') {
      if (!Array.isArray(section.content)) return false;
    } else if (typeof section.content !== 'string') {
      return false;
    }
  }

  if (article.faq !== undefined) {
    if (!Array.isArray(article.faq)) return false;
    for (const item of article.faq) {
      if (!item || typeof item.question !== 'string' || typeof item.answer !== 'string') {
        return false;
      }
    }
  }

  return true;
}

function checkAuth(req) {
  const expected = process.env.CONTENT_HUB_API_KEY;
  if (!expected) return false;

  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return false;
  return header.slice(7) === expected;
}

export async function handleHealthGet(res, json) {
  json(res, 200, { ok: true });
}

export async function handleContentPublishPost(req, res, json, readBody) {
  if (!checkAuth(req)) {
    json(res, 401, { error: 'Unauthorized' });
    return;
  }

  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : null;
  } catch {
    json(res, 400, { error: 'Invalid JSON' });
    return;
  }

  if (!validateArticle(body)) {
    json(res, 400, {
      error: 'Invalid article payload. Required: slug, title, description, sections',
    });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const payload = {
    ...body,
    publishedAt: body.publishedAt || today,
    updatedAt: today,
    keywords: Array.isArray(body.keywords) ? body.keywords : [],
    sections: body.sections,
    faq: Array.isArray(body.faq) ? body.faq : [],
    ...(typeof body.ogImage === 'string' && body.ogImage.trim()
      ? { ogImage: body.ogImage.trim() }
      : {}),
  };

  try {
    fs.mkdirSync(ARTICLES_DIR, { recursive: true });
    const filePath = path.join(ARTICLES_DIR, `${payload.slug}.json`);
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');

    json(res, 200, {
      ok: true,
      slug: payload.slug,
      url: `/blog/${payload.slug}`,
    });
  } catch (error) {
    console.error('Content publish error:', error);
    json(res, 500, { error: 'Failed to write article' });
  }
}
