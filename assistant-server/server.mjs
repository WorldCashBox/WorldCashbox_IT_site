import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.ASSISTANT_PORT ?? 3100);
const ALLOWED_ORIGINS = (process.env.ASSISTANT_ORIGINS ?? 'https://worldcashbox24.ru,http://localhost:4321,http://127.0.0.1:4321')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const faq = JSON.parse(fs.readFileSync(path.join(__dirname, 'faq.json'), 'utf8'));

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

function json(res, status, body, origin) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...corsHeaders(origin),
  });
  res.end(payload);
}

function corsHeaders(origin) {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin ?? '';
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  if (req.method === 'OPTIONS') {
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
    } catch {
      json(res, 400, { error: 'Некорректный запрос' }, origin);
    }
    return;
  }

  json(res, 404, { error: 'Not found' }, origin);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Assistant API listening on http://127.0.0.1:${PORT}`);
});
