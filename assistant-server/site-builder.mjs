import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';

// Groq закрыт для российских IP: при GROQ_HTTP_PROXY=http://host:port запрос идёт
// через HTTP CONNECT-прокси (fetch в Node прокси не поддерживает).
function fetchViaProxy(url, init, proxyUrl) {
  const target = new URL(url);
  const proxy = new URL(proxyUrl);
  const hostPort = `${target.hostname}:${target.port || 443}`;

  return new Promise((resolve, reject) => {
    const signal = init.signal;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    const connectReq = http.request({
      host: proxy.hostname,
      port: Number(proxy.port || 80),
      method: 'CONNECT',
      path: hostPort,
      headers: { Host: hostPort },
    });

    const onAbort = () => {
      connectReq.destroy();
      fail(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }));
    };
    if (signal?.aborted) return onAbort();
    signal?.addEventListener('abort', onAbort, { once: true });

    connectReq.on('error', fail);
    connectReq.on('connect', (connectRes, socket) => {
      if (connectRes.statusCode !== 200) {
        socket.destroy();
        return fail(new Error(`PROXY_CONNECT_${connectRes.statusCode}`));
      }
      const tlsSocket = tls.connect({ socket, servername: target.hostname });
      // createConnection в опциях игнорируется при наличии агента — подменяем его у самого агента.
      const agent = new https.Agent({ keepAlive: false });
      agent.createConnection = () => tlsSocket;
      const req = https.request(
        {
          method: init.method ?? 'GET',
          path: target.pathname + target.search,
          headers: { ...init.headers, Host: target.host },
          agent,
        },
        (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('error', fail);
          res.on('end', () => {
            if (settled) return;
            settled = true;
            const body = Buffer.concat(chunks).toString('utf8');
            resolve({
              ok: res.statusCode >= 200 && res.statusCode < 300,
              status: res.statusCode,
              text: async () => body,
            });
          });
        },
      );
      req.on('error', fail);
      signal?.addEventListener('abort', () => req.destroy(), { once: true });
      req.end(init.body);
    });
    connectReq.end();
  });
}

function groqFetch(url, init) {
  const proxy = (process.env.GROQ_HTTP_PROXY ?? '').trim();
  return proxy ? fetchViaProxy(url, init, proxy) : fetch(url, init);
}

function groqCompletionsUrl() {
  const base = (process.env.GROQ_API_BASE ?? 'https://api.groq.com/openai/v1')
    .trim()
    .replace(/\/$/, '');
  return `${base}/chat/completions`;
}

const DEFAULT_MODELS = [
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
];

const TEMPLATES = new Set(['business', 'tech', 'premium']);
const PALETTES = new Set(['lime', 'ocean', 'amber', 'violet', 'graphite']);
const MAX_HISTORY = 10;
const MAX_MESSAGE = 1200;

function text(value, max = 240) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function stringList(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => text(item, maxLength)).filter(Boolean).slice(0, maxItems);
}

function hasRussianText(value, minimumLetters = 6) {
  return (String(value).match(/[а-яё]/gi) ?? []).length >= minimumLetters;
}

function extractJson(value) {
  if (typeof value !== 'string') throw new Error('EMPTY_MODEL_RESPONSE');
  const cleaned = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('INVALID_MODEL_JSON');
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

export function sanitizeBuilderHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (turn) =>
        turn &&
        (turn.role === 'user' || turn.role === 'assistant') &&
        typeof turn.content === 'string',
    )
    .slice(-MAX_HISTORY)
    .map((turn) => ({
      role: turn.role,
      content: text(turn.content, MAX_MESSAGE),
    }))
    .filter((turn) => turn.content);
}

export function validateConversationResult(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('INVALID_CONVERSATION_RESULT');
  const answer = text(raw.answer, 420);
  if (!answer || !hasRussianText(answer)) throw new Error('INVALID_CONVERSATION_RESULT');
  return {
    answer,
    ready: Boolean(raw.ready),
    missing: stringList(raw.missing, 4, 60),
  };
}

export function validateLandingDraft(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('INVALID_DRAFT');

  const services = Array.isArray(raw.services)
    ? raw.services
        .map((item) => ({
          title: text(item?.title, 70),
          description: text(item?.description, 180),
        }))
        .filter((item) => item.title && item.description)
        .slice(0, 4)
    : [];

  const result = {
    businessName: text(raw.businessName, 80),
    industry: text(raw.industry, 80),
    tone: text(raw.tone, 80) || 'Уверенно и по делу',
    template: TEMPLATES.has(raw.template) ? raw.template : 'business',
    palette: PALETTES.has(raw.palette ?? raw.theme) ? (raw.palette ?? raw.theme) : 'lime',
    hero: {
      headline: text(raw.hero?.headline, 110),
      subheadline: text(raw.hero?.subheadline, 260),
      cta: text(raw.hero?.cta, 42) || 'Оставить заявку',
    },
    benefits: stringList(raw.benefits, 3, 100),
    services,
    about: text(raw.about, 500),
    contactPrompt: text(raw.contactPrompt, 180),
  };

  if (
    !result.businessName ||
    !result.industry ||
    !result.hero.headline ||
    !result.hero.subheadline ||
    result.services.length < 2 ||
    result.benefits.length < 2 ||
    !result.about ||
    !result.contactPrompt
  ) {
    throw new Error('INVALID_DRAFT');
  }

  const russianCopy = [
    result.hero.headline,
    result.hero.subheadline,
    result.about,
    result.contactPrompt,
    ...result.benefits,
    ...result.services.map((item) => item.description),
  ];
  if (russianCopy.some((value) => !hasRussianText(value))) {
    throw new Error('DRAFT_NOT_RUSSIAN');
  }

  return result;
}

export function sanitizeBuilderLead(data) {
  const builderBrief = sanitizeBuilderHistory(data?.builderBrief);
  let builderDraft;
  if (data?.builderDraft) {
    try {
      builderDraft = validateLandingDraft(data.builderDraft);
    } catch {
      builderDraft = undefined;
    }
  }
  return {
    builderBrief: builderBrief.length ? builderBrief : undefined,
    builderDraft,
  };
}

function models() {
  const configured = (process.env.GROQ_BUILDER_MODELS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return configured.length ? configured : DEFAULT_MODELS;
}

async function callModel(model, messages, signal) {
  const response = await groqFetch(groqCompletionsUrl(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${(process.env.GROQ_API_KEY ?? '').trim()}`,
      'Content-Type': 'application/json',
    },
    signal,
    body: JSON.stringify({
      model,
      temperature: 0.35,
      max_tokens: Number(process.env.GROQ_BUILDER_MAX_TOKENS ?? 1400),
      response_format: { type: 'json_object' },
      messages,
    }),
  });

  const body = await response.text();
  if (!response.ok) {
    const error = new Error(`GROQ_HTTP_${response.status}`);
    error.status = response.status;
    error.body = body.slice(0, 300);
    throw error;
  }

  const data = JSON.parse(body);
  return extractJson(data?.choices?.[0]?.message?.content);
}

async function requestWithFallback(messages, validate) {
  if (!(process.env.GROQ_API_KEY ?? '').trim()) {
    throw new Error('GROQ_NOT_CONFIGURED');
  }

  const timeoutMs = Number(process.env.GROQ_BUILDER_TIMEOUT_MS ?? 35_000);
  const failures = [];

  for (const model of models()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const raw = await callModel(model, messages, controller.signal);
      return { data: validate(raw), model };
    } catch (error) {
      failures.push(`${model}: ${error instanceof Error ? error.message : 'unknown'}`);
    } finally {
      clearTimeout(timer);
    }
  }

  const error = new Error('ALL_MODELS_FAILED');
  error.failures = failures;
  throw error;
}

const CONVERSATION_SYSTEM = `Ты — спокойный продуктовый интервьюер WorldCashbox. Помоги предпринимателю быстро собрать бриф для черновика одностраничного сайта.
Отвечай только JSON: {"answer":"одно короткое сообщение на русском","ready":true|false,"missing":["что ещё важно"]}.
Не задавай больше одного вопроса за ответ. Не повторяй уже известное. Для готовности достаточно понимать бизнес, аудиторию и основное предложение. Если данных достаточно или пользователь просит собирать — ready=true. Не обещай готовый рабочий сайт: это визуальный черновик.`;

const DRAFT_SYSTEM = `Ты — русский редактор и арт-директор. Создай содержательный черновик одностраничного сайта по переписке. Верни только JSON без markdown:
{
  "businessName":"название или понятное рабочее имя",
  "industry":"сфера",
  "tone":"краткое описание тона",
  "template":"business|tech|premium",
  "palette":"lime|ocean|amber|violet|graphite",
  "hero":{"headline":"до 110 символов","subheadline":"до 260","cta":"до 42"},
  "benefits":["ровно 3 конкретных преимущества"],
  "services":[{"title":"услуга","description":"польза"}],
  "about":"абзац о компании без выдуманных лет, цифр и наград",
  "contactPrompt":"мягкий призыв оставить контакт"
}
Все строки строго на русском. Дай 3–4 услуги. Не выдумывай цены, адреса, лицензии, гарантии, статистику или клиентов. Не пиши HTML/CSS/JS.`;

function historyToText(history) {
  return history.map((turn) => `${turn.role === 'user' ? 'Клиент' : 'Помощник'}: ${turn.content}`).join('\n');
}

export async function buildConversationReply({ message, history }) {
  const cleanMessage = text(message, MAX_MESSAGE);
  if (!cleanMessage) throw new Error('EMPTY_MESSAGE');
  const cleanHistory = sanitizeBuilderHistory(history);
  return requestWithFallback(
    [
      { role: 'system', content: CONVERSATION_SYSTEM },
      ...cleanHistory,
      { role: 'user', content: cleanMessage },
    ],
    validateConversationResult,
  );
}

export async function buildLandingDraft({ history, instruction, currentDraft }) {
  const cleanHistory = sanitizeBuilderHistory(history);
  if (!cleanHistory.some((turn) => turn.role === 'user')) throw new Error('EMPTY_BRIEF');

  const current = currentDraft ? validateLandingDraft(currentDraft) : null;
  const context = [
    'Переписка:',
    historyToText(cleanHistory),
    current ? `\nТекущий черновик:\n${JSON.stringify(current)}` : '',
    instruction ? `\nПоследняя правка клиента:\n${text(instruction, MAX_MESSAGE)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return requestWithFallback(
    [
      { role: 'system', content: DRAFT_SYSTEM },
      { role: 'user', content: context },
    ],
    validateLandingDraft,
  );
}

export async function completeRawJson(messages) {
  const result = await requestWithFallback(messages, (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('INVALID_DRAFT');
    return raw;
  });
  return result.data;
}
