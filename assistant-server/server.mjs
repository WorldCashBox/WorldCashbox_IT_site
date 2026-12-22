import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './load-env.mjs';
import { officeBot, officeQueue, wizardId } from './office.mjs';
import { chatWithAssistant, checkAssistantHealth, warmupAssistant } from './assistant-ai.mjs';
import { SYSTEM_PROMPT, buildUserMessage } from './prompt.mjs';
import { synthesizeSpeech } from './tts.mjs';
import { sendContactEmail, sendWizardLeadEmail, isMailConfigured } from './mail.mjs';
import { handleHealthGet, handleContentPublishPost } from './content-publish.mjs';
import { createSabyLeadFromContact, isSabyConfigured } from './saby-lead.mjs';
import { describeClientTime } from './client-time.mjs';
import { createWizardEmailQueue } from './wizard-email.mjs';
import { createWizardCrmQueue, wizardContactPayload } from './wizard-crm.mjs';
import {
  buildConversationReply,
  buildLandingDraft,
  completeRawJson,
  sanitizeBuilderLead,
} from './site-builder.mjs';
import {
  dispatchWizard,
  loadSessionStore,
  saveSessionStore,
} from './prompt-wizard.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const bot = officeBot(process.env.DIGITAL_OFFICE_TOKEN);
const office = process.env.DIGITAL_OFFICE_TOKEN
  ? officeQueue(path.join(__dirname, '..', 'data', 'office-outbox'), process.env.DIGITAL_OFFICE_TOKEN)
  : null;

const PORT = Number(process.env.ASSISTANT_PORT ?? 3100);
const MAX_BODY_BYTES = Number(process.env.API_MAX_BODY_BYTES ?? 65536);
const ALLOWED_ORIGINS = (process.env.ASSISTANT_ORIGINS ?? 'https://digital.worldcashbox.ru,http://localhost:4321,http://127.0.0.1:4321')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const BITRIX24_WEBHOOK_URL = (process.env.BITRIX24_WEBHOOK_URL ?? '').trim();
const CONTACT_WEBHOOK_URL = (process.env.CONTACT_WEBHOOK_URL ?? '').trim();

const RATE_LIMITS = {
  '/api/assistant/chat': { windowMs: 60_000, max: 30 },
  '/api/site-builder/chat': { windowMs: 60_000, max: 12 },
  '/api/site-builder/generate': { windowMs: 60_000, max: 5 },
  '/api/site-builder/sessions': { windowMs: 60_000, max: 8 },
  '/api/contact': { windowMs: 60_000, max: 10 },
  '/api/content/publish': { windowMs: 60_000, max: 30 },
};

const CONTENT_MAX_BODY_BYTES = Number(process.env.CONTENT_MAX_BODY_BYTES ?? 1_048_576);

const FIELD_LIMITS = {
  name: 120,
  phone: 24,
  email: 254,
  message: 2000,
  source: 200,
  topic: 40,
  topicDetail: 240,
};

const CONTACT_TOPICS = {
  website: 'Сайт',
  crm: 'CRM',
  bot: 'Бот',
  custom: 'Своя разработка',
  other: 'Другое',
};

const faq = JSON.parse(fs.readFileSync(path.join(__dirname, 'faq.json'), 'utf8'));
const knowledgeBase = office ? '' : fs.readFileSync(path.join(__dirname, 'knowledge-base.md'), 'utf8');
const rateLimitBuckets = new Map();

function trimAssistantAnswer(text) {
  const maxChars = Number(process.env.ASSISTANT_MAX_CHARS ?? 420);
  let cleaned = text
    .trim()
    .replace(/\*\*/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n');

  if (cleaned.length <= maxChars) return cleaned;

  const slice = cleaned.slice(0, maxChars);
  const lastEnd = Math.max(
    slice.lastIndexOf('.'),
    slice.lastIndexOf('!'),
    slice.lastIndexOf('?'),
  );

  if (lastEnd > maxChars * 0.45) {
    return slice.slice(0, lastEnd + 1).trim();
  }

  return `${slice.trim()}…`;
}

function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];

  const maxTurns = Number(process.env.CHAT_HISTORY_TURNS ?? 6);

  return raw
    .filter(
      (turn) =>
        turn &&
        (turn.role === 'user' || turn.role === 'assistant') &&
        typeof turn.content === 'string',
    )
    .slice(-maxTurns)
    .map((turn) => ({
      role: turn.role,
      content: turn.content.trim().slice(0, 500),
    }))
    .filter((turn) => turn.content);
}

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchFaqMessage(message) {
  const normalized = normalize(message);
  const fallback = faq.entries.find((entry) => entry.id === 'fallback');

  if (!normalized) return fallback;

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

async function generateAssistantReply(message, history = []) {
  const plan = await bot.decide(message, history);
  const fallback = plan?.reply?.answer
    ? {id: plan.reply.id, answer: plan.reply.answer, mood:'neutral', audioFile:null}
    : null;
  if (plan?.kind === 'answer' && fallback) return fallback;
  if (office && !(plan?.kind === 'model' && plan.system && plan.user)) {
    const {id, answer, audioFile, mood} = matchFaqMessage(message);
    return {id, answer, audioFile, mood};
  }
  try {
    const answer = trimAssistantAnswer(
      await chatWithAssistant({
        system: plan?.system || SYSTEM_PROMPT,
        user: plan?.user || buildUserMessage(knowledgeBase, message),
        history,
      }),
    );

    const reply = {
      id: 'llm',
      answer,
      mood: 'neutral',
      audioFile: null,
    };

    const speech = await synthesizeSpeech(answer);
    if (speech) {
      reply.audioBase64 = speech.audioBase64;
      reply.lipsync = speech.lipsync;
    }

    return reply;
  } catch (error) {
    console.warn('Assistant unavailable, FAQ fallback:', error instanceof Error ? error.message : error);
    if (fallback) return fallback;
    const entry = matchFaqMessage(message);
    return {
      id: entry.id,
      answer: entry.answer,
      audioFile: entry.audioFile,
      mood: entry.mood,
    };
  }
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

function formatBuilderLead(payload) {
  const lines = [];
  if (payload.builderBrief?.length) {
    lines.push(
      'AI-бриф:',
      ...payload.builderBrief.map(
        (turn) => `${turn.role === 'user' ? 'Клиент' : 'AI'}: ${turn.content}`,
      ),
    );
  }
  if (payload.builderDraft) {
    lines.push('JSON черновика:', JSON.stringify(payload.builderDraft));
  }
  return lines.join('\n');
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
    TITLE: `Заявка с сайта: ${payload.name}${payload.topicLabel ? ` — ${payload.topicLabel}` : ''}`,
    NAME: payload.name,
    PHONE: [{ VALUE: payload.phone, VALUE_TYPE: 'WORK' }],
    COMMENTS: [
      payload.topicLabel ? `Тема: ${payload.topicLabel}` : '',
      payload.topicDetail ? `Уточнение: ${payload.topicDetail}` : '',
      payload.source ? `Страница: ${payload.source}` : '',
      payload.clientTime ? `Время клиента на момент заявки: ${payload.clientTime}` : '',
      payload.message ? `Комментарий: ${payload.message}` : '',
      formatBuilderLead(payload),
      payload.email ? `Email: ${payload.email}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    SOURCE_ID: 'WEB',
    SOURCE_DESCRIPTION: 'digital.worldcashbox.ru',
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
      source: payload.source ?? 'digital.worldcashbox.ru',
      page: payload.source,
      topic: payload.topic,
      topicLabel: payload.topicLabel,
      topicDetail: payload.topicDetail,
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      message: payload.message,
      clientTime: payload.clientTime,
      timeZone: payload.timeZone,
      builderBrief: payload.builderBrief,
      builderDraft: payload.builderDraft,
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
  const topicRaw = trimField(data.topic, FIELD_LIMITS.topic);
  const topicDetail = trimField(data.topicDetail, FIELD_LIMITS.topicDetail);
  const website = trimField(data.website, 200);
  const builder = sanitizeBuilderLead(data);
  const clientTime = describeClientTime(trimField(data.timeZone, 64));

  const errors = [];

  if (!name) errors.push('name');
  if (!phone || phone.length < 6) errors.push('phone');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('email');
  if (!topicRaw || !Object.prototype.hasOwnProperty.call(CONTACT_TOPICS, topicRaw)) errors.push('topic');
  if ((topicRaw === 'custom' || topicRaw === 'other') && !topicDetail) errors.push('topicDetail');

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
      topic: topicRaw,
      topicLabel: CONTACT_TOPICS[topicRaw],
      topicDetail:
        topicRaw === 'custom' || topicRaw === 'other' ? topicDetail || undefined : undefined,
      source: source || undefined,
      clientTime,
      timeZone: clientTime ? trimField(data.timeZone, 64) : undefined,
      website,
      ...builder,
    },
  };
}

async function dispatchContactLead(payload, conversationId) {
  const channels = [];
  if (office) channels.push(['office', async () => office.enqueue({...payload, conversationId})]);

  if (isMailConfigured()) channels.push(['email', () => sendContactEmail(payload)]);
  if (isSabyConfigured()) {
    channels.push([
      'saby',
      async () => {
        const result = await createSabyLeadFromContact(payload);
        if (!result.ok) throw new Error(result.error || 'Saby failed');
        return true;
      },
    ]);
  }
  if (BITRIX24_WEBHOOK_URL) channels.push(['bitrix', () => forwardToBitrix(payload)]);
  if (CONTACT_WEBHOOK_URL) channels.push(['webhook', () => forwardToGenericWebhook(payload)]);

  if (channels.length === 0) {
    return { ok: false, error: 'NOT_CONFIGURED' };
  }

  const results = await Promise.allSettled(channels.map(([, fn]) => fn()));
  const delivered = [];

  for (let index = 0; index < channels.length; index += 1) {
    const [name,] = channels[index];
    const result = results[index];
    if (result.status === 'fulfilled' && result.value) {
      delivered.push(name);
    } else if (result.status === 'rejected') {
      console.error(`Contact channel ${name} failed:`, result.reason);
    }
  }

  if (delivered.length === 0) {
    return { ok: false, error: 'DELIVERY_FAILED' };
  }

  return { ok: true, delivered };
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

    const dispatch = await dispatchContactLead(validated.payload, validated.payload.source?.endsWith("#assistant") ? bot.conversation(req) : undefined);

    if (!dispatch.ok) {
      json(
        res,
        dispatch.error === 'NOT_CONFIGURED' ? 503 : 502,
        { error: dispatch.error },
        origin,
      );
      return;
    }

    json(res, 200, { ok: true, delivered: dispatch.delivered }, origin);
  } catch (error) {
    if (error instanceof Error && error.message === 'BODY_TOO_LARGE') {
      json(res, 413, { error: 'Слишком большой запрос' }, origin);
      return;
    }

    console.error('Contact form error:', error);
    json(res, 502, { error: 'Не удалось отправить заявку' }, origin);
  }
}

const WIZARD_STORE_FILE = path.join(__dirname, '..', 'data', 'builder-sessions.json');
const wizardStore = loadSessionStore(WIZARD_STORE_FILE);

function persistWizard() {
  saveSessionStore(WIZARD_STORE_FILE, wizardStore);
}

async function wizardTurnstileOk(token) {
  const secret = (process.env.TURNSTILE_SECRET ?? '').trim();
  if (!secret) return true;
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ secret, response: typeof token === 'string' ? token : '' }),
  });
  const data = await response.json();
  return Boolean(data.success);
}

async function sendWizardLead(lead) {
  const bitrixBase = getBitrixWebhookBase();
  if (!bitrixBase) throw new Error('NOT_CONFIGURED');
  const contactLine = lead.contact ? `Контакт ${lead.contact.channel}: ${lead.contact.value}` : '';
  const fields = {
    TITLE: `Конструктор: ${lead.payload.companyName || lead.payload.niche}`,
    NAME: lead.payload.companyName || lead.payload.niche,
    COMMENTS: [JSON.stringify(lead.payload), contactLine].filter(Boolean).join('\n'),
    SOURCE_ID: 'WEB',
    SOURCE_DESCRIPTION: 'digital.worldcashbox.ru/create',
  };
  if (lead.contact?.channel === 'phone') {
    fields.PHONE = [{ VALUE: lead.contact.value, VALUE_TYPE: 'WORK' }];
  }
  if (lead.contact?.channel === 'email') {
    fields.EMAIL = [{ VALUE: lead.contact.value, VALUE_TYPE: 'WORK' }];
  }
  if (lead.contact?.replyContact) {
    const reply = lead.contact.replyContact;
    if (reply.includes('@')) fields.EMAIL = [{ VALUE: reply, VALUE_TYPE: 'WORK' }];
    else fields.PHONE = [{ VALUE: reply, VALUE_TYPE: 'WORK' }];
  }
  const response = await fetch(`${bitrixBase}crm.lead.add.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  if (!response.ok) throw new Error(`Bitrix24: HTTP ${response.status}`);
  const data = await response.json();
  if (data.error) throw new Error(data.error_description ?? data.error);
  return true;
}

// Лид из опросника уходит на почту, когда клиент оставил контакт (раньше контакта нечем отвечать).
// Повторная отправка — только если контакт изменился.
const drainWizardEmails = createWizardEmailQueue({
  store: wizardStore,
  send: sendWizardLeadEmail,
  persist: persistWizard,
});
async function flushWizardEmails() {
  if (isMailConfigured()) await drainWizardEmails();
}
const flushWizardLeads = createWizardCrmQueue({
  store: wizardStore,
  persist: persistWizard,
  senders: {
    ...(office ? { office: session => office.enqueue({
      ...wizardContactPayload(session), city: session.brief.city,
    }, wizardId(session)) } : {}),
    ...(isSabyConfigured() ? { saby: async session => {
      const result = await createSabyLeadFromContact(wizardContactPayload(session));
      if (!result.ok) throw new Error(result.error);
      return true;
    } } : {}),
    ...(BITRIX24_WEBHOOK_URL ? { bitrix: session => sendWizardLead(session.lead) } : {}),
  },
});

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

  if ((url.pathname === '/health' || url.pathname === '/api/assistant/health') && req.method === 'GET') {
    const assistant = await checkAssistantHealth();
    json(
      res,
      assistant.ok ? 200 : 503,
      {
        ok: assistant.ok,
        assistant,
      },
      origin,
    );
    return;
  }

  if (url.pathname === '/api/assistant/suggestions' && req.method === 'GET') {
    const [profile, rules] = await Promise.all([bot.profile(), bot.suggestions()]);
    res.setHeader('Cache-Control', 'private, no-store');
    json(
      res,
      200,
      {
        name: profile?.name || undefined,
        welcome: profile?.welcome || faq.welcome,
        suggestions: rules?.suggestions ?? faq.entries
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
      const history = sanitizeHistory(data.history);

      if (!message.trim()) {
        json(res, 400, { error: 'Пустое сообщение' }, origin);
        return;
      }

      const reply = await generateAssistantReply(message, history);
      await bot.record(req, res, message, reply.answer);
      json(res, 200, reply, origin);
    } catch (error) {
      if (error instanceof Error && error.message === 'BODY_TOO_LARGE') {
        json(res, 413, { error: 'Слишком большой запрос' }, origin);
        return;
      }

      console.error('Assistant chat error:', error);
      const message = error instanceof Error ? error.message : 'Не удалось получить ответ';
      const isOllamaDown =
        error instanceof Error &&
        (error.name === 'AbortError' ||
          message.includes('Ollama') ||
          message.includes('CUDA') ||
          message.includes('GPU'));

      json(
        res,
        isOllamaDown ? 503 : 500,
        { error: message },
        origin,
      );
    }
    return;
  }

  if (
    url.pathname.startsWith('/api/site-builder/sessions') ||
    url.pathname.startsWith('/api/site-builder/share/')
  ) {
    if (isRateLimited(clientIp, '/api/site-builder/sessions')) {
      json(res, 429, { error: 'Слишком много запросов. Подождите минуту.', code: 'RATE_LIMIT' }, origin);
      return;
    }

    try {
      const raw = req.method === 'GET' ? '' : await readBody(req);
      const body = raw ? JSON.parse(raw) : {};
      const checkingCaptcha = req.method === 'POST' && url.pathname === '/api/site-builder/sessions';
      const result = await dispatchWizard({
        method: req.method ?? 'GET',
        pathname: url.pathname,
        body,
        store: wizardStore,
        now: new Date(),
        turnstileOk: checkingCaptcha ? await wizardTurnstileOk(body.turnstileToken) : true,
        complete: completeRawJson,
      });
      if (!result) {
        json(res, 404, { code: 'NOT_FOUND' }, origin);
        return;
      }
      persistWizard();
      if (req.method === 'POST' && /\/sessions\/[^/]+\/contact$/.test(url.pathname) && result.status === 200) {
        void flushWizardEmails();
        void flushWizardLeads();
      }
      json(res, result.status, result.payload, origin);
    } catch (error) {
      const tooLarge = error instanceof Error && error.message === 'BODY_TOO_LARGE';
      json(
        res,
        tooLarge ? 413 : 500,
        { error: tooLarge ? 'Слишком большой запрос' : 'Не удалось собрать черновик', code: 'BUILDER_FAILED' },
        origin,
      );
    }
    return;
  }

  if (
    (url.pathname === '/api/site-builder/chat' ||
      url.pathname === '/api/site-builder/generate') &&
    req.method === 'POST'
  ) {
    if (isRateLimited(clientIp, url.pathname)) {
      json(res, 429, { error: 'Слишком много запросов. Подождите минуту.' }, origin);
      return;
    }

    try {
      const raw = await readBody(req);
      const data = raw ? JSON.parse(raw) : {};
      const result =
        url.pathname === '/api/site-builder/chat'
          ? await buildConversationReply(data)
          : await buildLandingDraft(data);

      json(
        res,
        200,
        url.pathname === '/api/site-builder/chat'
          ? { ok: true, ...result.data, model: result.model }
          : { ok: true, ...result },
        origin,
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : 'BUILDER_FAILED';
      const clientError = ['EMPTY_MESSAGE', 'EMPTY_BRIEF', 'INVALID_DRAFT'].includes(code);
      const notConfigured = code === 'GROQ_NOT_CONFIGURED';
      console.error('Site builder error:', code, error?.failures ?? '');
      json(
        res,
        clientError ? 400 : notConfigured ? 503 : 502,
        {
          error: notConfigured
            ? 'AI-конструктор пока не настроен'
            : clientError
              ? 'Не хватает данных для черновика'
              : 'Не удалось получить ответ от моделей',
          code,
        },
        origin,
      );
    }
    return;
  }

  if (url.pathname === '/api/contact' && req.method === 'POST') {
    await handleContactPost(req, res, origin);
    return;
  }

  if (url.pathname === '/api/health' && req.method === 'GET') {
    await handleHealthGet(res, json);
    return;
  }

  if (url.pathname === '/api/content/publish' && req.method === 'POST') {
    if (isRateLimited(clientIp, '/api/content/publish')) {
      json(res, 429, { error: 'Too many requests' }, origin);
      return;
    }

    try {
      await handleContentPublishPost(
        req,
        res,
        json,
        (request) => readBody(request, CONTENT_MAX_BODY_BYTES),
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'BODY_TOO_LARGE') {
        json(res, 413, { error: 'Payload too large' }, origin);
        return;
      }
      console.error('Content publish error:', error);
      json(res, 500, { error: 'Failed to publish article' }, origin);
    }
    return;
  }

  json(res, 404, { error: 'Not found' }, origin);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Assistant API listening on http://127.0.0.1:${PORT}`);
  if (office) {
    void office.flush();
    setInterval(office.flush, 30000).unref();
  }
  void flushWizardEmails();
  setInterval(() => void flushWizardEmails(), 60_000).unref();
  void flushWizardLeads();
  setInterval(() => void flushWizardLeads(), 60_000).unref();
  if ((process.env.OLLAMA_WARMUP ?? 'true').toLowerCase() !== 'false') {
    void warmupAssistant();
  }
});
