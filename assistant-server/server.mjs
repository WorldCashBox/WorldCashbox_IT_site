import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadEnvFile() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;

    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

const PORT = Number(process.env.ASSISTANT_PORT ?? 3100);
const MAX_BODY_BYTES = Number(process.env.API_MAX_BODY_BYTES ?? 65536);
const ALLOWED_ORIGINS = (process.env.ASSISTANT_ORIGINS ?? 'https://worldcashbox24.ru,http://localhost:4321,http://127.0.0.1:4321')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const BITRIX24_WEBHOOK_URL = (process.env.BITRIX24_WEBHOOK_URL ?? '').trim();
const CONTACT_WEBHOOK_URL = (process.env.CONTACT_WEBHOOK_URL ?? '').trim();

const RATE_LIMITS = {
  '/api/assistant/chat': { windowMs: 60_000, max: 30 },
  '/api/contact': { windowMs: 60_000, max: 10 },
};

const FIELD_LIMITS = {
  name: 120,
  phone: 24,
  email: 254,
  message: 2000,
  source: 200,
};

const faq = JSON.parse(fs.readFileSync(path.join(__dirname, 'faq.json'), 'utf8'));
const rateLimitBuckets = new Map();

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchMessage(message) {
  const normalized = normalize(message);
  const fallback = faq.entries.find((entry) => entry.id === 'fallback');

  if (!normalized) {
    return fallback;
  }

  let best = null;
  let bestScore = 0;

  for (const entry of faq.entries) {
    if (entry.id === 'fallback') continue;

    let score = 0;
    for (const keyword of entry.keywords) {
      if (normalized.includes(normalize(keyword))) {
        score += keyword.length > 4 ? 2 : 1;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  return best ?? fallback;
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function isOriginAllowed(origin) {
  return Boolean(origin && ALLOWED_ORIGINS.includes(origin));
}

function corsHeaders(origin) {
  if (!isOriginAllowed(origin)) {
    return { Vary: 'Origin' };
  }

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function json(res, status, body, origin) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...corsHeaders(origin),
  });
  res.end(payload);
}

function readBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function trimField(value, max) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function isRateLimited(key, pathname) {
  const rule = RATE_LIMITS[pathname];
  if (!rule) return false;

  const now = Date.now();
  const bucketKey = `${pathname}:${key}`;
  const bucket = rateLimitBuckets.get(bucketKey) ?? { count: 0, resetAt: now + rule.windowMs };

  if (now >= bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + rule.windowMs;
  }

  bucket.count += 1;
  rateLimitBuckets.set(bucketKey, bucket);

  if (rateLimitBuckets.size > 10_000) {
    for (const [storedKey, storedBucket] of rateLimitBuckets) {
      if (now >= storedBucket.resetAt) rateLimitBuckets.delete(storedKey);
    }
  }

  return bucket.count > rule.max;
}

function getBitrixWebhookBase() {
  if (!BITRIX24_WEBHOOK_URL) return undefined;
  return BITRIX24_WEBHOOK_URL.endsWith('/') ? BITRIX24_WEBHOOK_URL : `${BITRIX24_WEBHOOK_URL}/`;
}

async function forwardToBitrix(payload) {
  const bitrixBase = getBitrixWebhookBase();
  if (!bitrixBase) return false;

  const fields = {
    TITLE: `Заявка с сайта: ${payload.name}`,
    NAME: payload.name,
    PHONE: [{ VALUE: payload.phone, VALUE_TYPE: 'WORK' }],
    COMMENTS: [
      payload.source ? `Страница: ${payload.source}` : '',
      payload.message,
      payload.email ? `Email: ${payload.email}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    SOURCE_ID: 'WEB',
    SOURCE_DESCRIPTION: 'worldcashbox24.ru',
  };

  if (payload.email) {
    fields.EMAIL = [{ VALUE: payload.email, VALUE_TYPE: 'WORK' }];
  }

  const response = await fetch(`${bitrixBase}crm.lead.add.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });

  if (!response.ok) {
    throw new Error(`Bitrix24: HTTP ${response.status}`);
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(data.error_description ?? data.error);
  }

  return true;
}

async function forwardToGenericWebhook(payload) {
  if (!CONTACT_WEBHOOK_URL) return false;

  const response = await fetch(CONTACT_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: payload.source ?? 'worldcashbox24.ru',
      page: payload.source,
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      message: payload.message,
    }),
  });

  if (!response.ok) {
    throw new Error(`Webhook: HTTP ${response.status}`);
  }

  return true;
}

function validateContactPayload(data) {
  const name = trimField(data.name, FIELD_LIMITS.name);
  const phone = trimField(data.phone, FIELD_LIMITS.phone);
  const email = trimField(data.email, FIELD_LIMITS.email);
  const message = trimField(data.message, FIELD_LIMITS.message);
  const source = trimField(data.source, FIELD_LIMITS.source);
  const website = trimField(data.website, 200);

  const errors = [];

  if (!name) errors.push('name');
  if (!phone || phone.length < 6) errors.push('phone');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('email');

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    payload: {
      name,
      phone,
      email: email || undefined,
      message: message || undefined,
      source: source || undefined,
      website,
    },
  };
}

async function handleContactPost(req, res, origin) {
  const clientIp = getClientIp(req);

  if (isRateLimited(clientIp, '/api/contact')) {
    json(res, 429, { error: 'Слишком много запросов. Попробуйте позже.' }, origin);
    return;
  }

  try {
    const raw = await readBody(req);
    const data = raw ? JSON.parse(raw) : {};
    const validated = validateContactPayload(data);

    if (!validated.ok) {
      json(res, 400, { error: 'Некорректные данные формы' }, origin);
      return;
    }

    if (validated.payload.website) {
      json(res, 200, { ok: true }, origin);
      return;
    }

    const forwarded =
      (await forwardToBitrix(validated.payload)) || (await forwardToGenericWebhook(validated.payload));

    if (!forwarded) {
      json(res, 503, { error: 'NOT_CONFIGURED' }, origin);
      return;
    }

    json(res, 200, { ok: true }, origin);
  } catch (error) {
    if (error instanceof Error && error.message === 'BODY_TOO_LARGE') {
      json(res, 413, { error: 'Слишком большой запрос' }, origin);
      return;
    }

    console.error('Contact form error:', error);
    json(res, 502, { error: 'Не удалось отправить заявку' }, origin);
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin ?? '';
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const clientIp = getClientIp(req);

  if (req.method === 'OPTIONS') {
    if (!isOriginAllowed(origin)) {
      res.writeHead(403, corsHeaders(origin));
      res.end();
      return;
    }

    res.writeHead(204, corsHeaders(origin));
    res.end();
    return;
  }

  if (url.pathname === '/health' && req.method === 'GET') {
    json(res, 200, { ok: true }, origin);
    return;
  }

  if (url.pathname === '/api/assistant/suggestions' && req.method === 'GET') {
    json(
      res,
      200,
      {
        welcome: faq.welcome,
        suggestions: faq.entries
          .filter((entry) => entry.id !== 'fallback')
          .map((entry) => ({
            id: entry.id,
            label: entry.label,
          })),
      },
      origin,
    );
    return;
  }

  if (url.pathname === '/api/assistant/chat' && req.method === 'POST') {
    if (isRateLimited(clientIp, '/api/assistant/chat')) {
      json(res, 429, { error: 'Слишком много запросов. Попробуйте позже.' }, origin);
      return;
    }

    try {
      const raw = await readBody(req);
      const data = raw ? JSON.parse(raw) : {};
      const message = typeof data.message === 'string' ? data.message.slice(0, 500) : '';
      const entry = matchMessage(message);

      json(
        res,
        200,
        {
          id: entry.id,
          answer: entry.answer,
          audioFile: entry.audioFile,
          mood: entry.mood,
        },
        origin,
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'BODY_TOO_LARGE') {
        json(res, 413, { error: 'Слишком большой запрос' }, origin);
        return;
      }

      json(res, 400, { error: 'Некорректный запрос' }, origin);
    }
    return;
  }

  if (url.pathname === '/api/contact' && req.method === 'POST') {
    await handleContactPost(req, res, origin);
    return;
  }

  json(res, 404, { error: 'Not found' }, origin);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Assistant API listening on http://127.0.0.1:${PORT}`);
});
