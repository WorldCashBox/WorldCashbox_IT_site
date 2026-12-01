import fs from 'node:fs';
import path from 'node:path';

const GUEST_MS = 5 * 60 * 1000;
const EXTENDED_MS = 7 * 24 * 60 * 60 * 1000;
const CHANNELS = new Set(['phone', 'telegram', 'max', 'vk', 'email']);

const SYSTEM_PROMPT = `Ты заполняешь только слоты визитки. Верни один JSON-объект и ничего больше.
Форма строго такая:
{"businessName":"название","city":"город","hero":{"headline":"заголовок","subheadline":"подзаголовок","cta":"кнопка"},"services":[{"title":"услуга","description":"польза"}],"highlight":"короткая особенность места или пустая строка","about":"абзац","contactPrompt":"призыв"}
hero — объект с тремя строками, не одна строка. services — массив из 2–4 услуг, только то, чем бизнес зарабатывает. Необычную деталь места пиши в highlight, не в services. Не выдумывай адрес, телефон и часы. Не добавляй другие поля. Не пиши HTML. Все строки на русском.`;

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function cleanBrief(brief) {
  return {
    siteType: brief?.siteType,
    niche: text(brief?.niche, 160),
    city: text(brief?.city, 80),
    offerings: text(brief?.offerings, 400),
    prompt: text(brief?.prompt, 2000),
    companyName: text(brief?.companyName, 120),
    hasWebsite: Boolean(brief?.hasWebsite),
  };
}

function messagesFor(brief) {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify({ user_brief: brief }) },
  ];
}

function exactKeys(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.every((key) => allowed.includes(key)) && allowed.every((key) => keys.includes(key));
}

function acceptDraft(raw) {
  const allowed = new Set(['businessName', 'city', 'hero', 'services', 'highlight', 'about', 'contactPrompt']);
  const required = ['businessName', 'hero', 'services', 'about', 'contactPrompt', 'city'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const keys = Object.keys(raw);
  if (!keys.every((key) => allowed.has(key)) || !required.every((key) => keys.includes(key))) return null;
  if (!exactKeys(raw.hero, ['headline', 'subheadline', 'cta'])) return null;
  if (!Array.isArray(raw.services) || raw.services.length < 1 || raw.services.length > 6) return null;
  const services = [];
  for (const item of raw.services) {
    if (!exactKeys(item, ['title', 'description'])) return null;
    const title = text(item.title, 80);
    const description = text(item.description, 240);
    if (!title || !description) return null;
    services.push({ title, description });
  }
  const highlight = text(raw.highlight, 240);
  const draft = {
    businessName: text(raw.businessName, 80),
    city: text(raw.city, 80),
    hero: {
      headline: text(raw.hero.headline, 110),
      subheadline: text(raw.hero.subheadline, 260),
      cta: text(raw.hero.cta, 42),
    },
    services,
    about: text(raw.about, 600),
    contactPrompt: text(raw.contactPrompt, 160),
  };
  if (highlight) draft.highlight = highlight;
  if (!draft.businessName || !draft.city || !draft.hero.headline || !draft.hero.subheadline || !draft.hero.cta) return null;
  if (!draft.about || !draft.contactPrompt) return null;
  return draft;
}

function findByKey(store, idempotencyKey) {
  for (const session of store.values()) {
    if (session.idempotencyKey === idempotencyKey) return session;
  }
  return null;
}

function publicSession(session) {
  return {
    sessionId: session.sessionId,
    generationStatus: session.generationStatus,
    lead: {
      id: session.lead.id,
      status: session.lead.status,
      attempts: session.lead.attempts,
      contact: session.lead.contact,
    },
  };
}

export async function createWizardSession({ store, now, turnstileOk, idempotencyKey, brief, complete }) {
  if (!turnstileOk) throw new Error('TURNSTILE_FAILED');
  const clean = cleanBrief(brief);
  if (clean.siteType !== 'landing_services') throw new Error('TYPE_LATER');
  if (!clean.niche || !clean.city || !clean.offerings || !clean.prompt) throw new Error('EMPTY_BRIEF');

  const existing = idempotencyKey ? findByKey(store, idempotencyKey) : null;
  if (existing) return publicSession(existing);

  const session = {
    sessionId: crypto.randomUUID(),
    idempotencyKey,
    brief: clean,
    draft: null,
    generationStatus: 'running',
    expiresAt: new Date(now.getTime() + GUEST_MS).toISOString(),
    shareSlug: null,
    lead: {
      id: crypto.randomUUID(),
      status: 'pending',
      attempts: 0,
      nextRetryAt: now.toISOString(),
      contact: null,
      payload: clean,
    },
  };
  store.set(session.sessionId, session);

  try {
    const raw = await complete(messagesFor(clean));
    const draft = acceptDraft(raw);
    if (!draft) {
      session.generationStatus = 'failed';
      console.error('Wizard draft rejected:', raw && typeof raw === 'object' ? Object.keys(raw).join(',') : typeof raw);
    } else {
      session.draft = draft;
      session.generationStatus = 'ready';
    }
  } catch (error) {
    session.generationStatus = 'failed';
    console.error('Wizard generation failed:', error instanceof Error ? error.message : 'unknown');
  }

  return publicSession(session);
}

export function demoView(store, sessionId, now) {
  const session = store.get(sessionId);
  if (!session) throw new Error('NOT_FOUND');
  const expired = now.getTime() > new Date(session.expiresAt).getTime();
  const blurred = expired && !session.lead.contact;
  return {
    blurred,
    expiresAt: session.expiresAt,
    draft: session.draft,
    requiresContactForShare: !session.lead.contact,
  };
}

export function attachContact(store, sessionId, now, contact) {
  const session = store.get(sessionId);
  if (!session) throw new Error('NOT_FOUND');
  const channel = contact?.channel;
  const value = text(contact?.value, 160);
  if (!CHANNELS.has(channel) || !value) throw new Error('INVALID_CONTACT');
  const replyContact = text(contact?.replyContact, 160);
  const isPhone = value => /^\+?[\d\s()-]{10,25}$/.test(value) && value.replace(/\D/g, '').length >= 10;
  const isEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  if (channel === 'phone' && !isPhone(value)) throw new Error('INVALID_CONTACT');
  if (channel === 'email' && !isEmail(value)) throw new Error('INVALID_CONTACT');
  if (!['phone', 'email'].includes(channel) && !replyContact) throw new Error('INVALID_CONTACT');
  if (replyContact && !isPhone(replyContact) && !isEmail(replyContact)) throw new Error('INVALID_CONTACT');
  session.lead.contact = { channel, value, ...(replyContact ? { replyContact } : {}) };
  session.lead.status = 'pending';
  session.expiresAt = new Date(now.getTime() + EXTENDED_MS).toISOString();
  return publicSession(session);
}

export function shareSession(store, sessionId, now) {
  const session = store.get(sessionId);
  if (!session) throw new Error('NOT_FOUND');
  if (!session.lead.contact) throw new Error('CONTACT_REQUIRED');
  if (now.getTime() > new Date(session.expiresAt).getTime()) throw new Error('EXPIRED');
  if (!session.shareSlug) session.shareSlug = crypto.randomUUID();
  return {
    shareUrl: `https://digital.worldcashbox.ru/create?draft=${session.shareSlug}`,
    expiresAt: session.expiresAt,
  };
}

export async function retryGenerate({ store, now, sessionId, complete }) {
  const session = store.get(sessionId);
  if (!session) throw new Error('NOT_FOUND');
  session.generationStatus = 'running';
  try {
    const raw = await complete(messagesFor(session.brief));
    const draft = acceptDraft(raw);
    if (!draft) {
      session.generationStatus = 'failed';
      console.error('Wizard retry rejected:', raw && typeof raw === 'object' ? Object.keys(raw).join(',') : typeof raw);
    } else {
      session.draft = draft;
      session.generationStatus = 'ready';
      if (!session.lead.contact) {
        session.expiresAt = new Date(now.getTime() + GUEST_MS).toISOString();
      }
    }
  } catch (error) {
    session.generationStatus = 'failed';
    console.error('Wizard retry failed:', error instanceof Error ? error.message : 'unknown');
  }
  return publicSession(session);
}

export async function syncOutbox({ store, now, send }) {
  const pending = [...store.values()].map((session) => session.lead).filter((lead) => lead.status === 'pending');
  for (const lead of pending) {
    try {
      await send(lead);
      lead.status = 'synced';
    } catch {
      lead.attempts += 1;
      lead.status = 'pending';
      lead.nextRetryAt = new Date(now.getTime() + Math.min(15 * 60 * 1000, 30_000 * lead.attempts)).toISOString();
    }
  }
  return pending;
}

export function loadSessionStore(file) {
  const store = new Map();
  try {
    const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(rows)) {
      for (const row of rows) {
        if (row?.sessionId) store.set(row.sessionId, row);
      }
    }
  } catch {
    // A missing file is a fresh queue.
  }
  return store;
}

export function saveSessionStore(file, store) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify([...store.values()]));
}

export function findByShareSlug(store, slug) {
  for (const session of store.values()) {
    if (session.shareSlug === slug) return session;
  }
  return null;
}

const WIZARD_ERRORS = {
  TURNSTILE_FAILED: 403,
  TYPE_LATER: 400,
  EMPTY_BRIEF: 400,
  CONTACT_REQUIRED: 403,
  NOT_FOUND: 404,
  INVALID_CONTACT: 400,
  EXPIRED: 410,
};

export async function dispatchWizard({ method, pathname, body, store, now, turnstileOk, complete }) {
  const shareMatch = pathname.match(/^\/api\/site-builder\/share\/([^/]+)$/);
  if (shareMatch && method === 'GET') {
    const session = findByShareSlug(store, decodeURIComponent(shareMatch[1]));
    if (!session) return { status: 404, payload: { code: 'NOT_FOUND' } };
    if (now.getTime() >= new Date(session.expiresAt).getTime()) {
      return { status: 410, payload: { code: 'EXPIRED' } };
    }
    if (session.generationStatus !== 'ready' || !session.draft) {
      return { status: 404, payload: { code: 'NOT_FOUND' } };
    }
    return { status: 200, payload: demoView(store, session.sessionId, now) };
  }

  const match = pathname.match(/^\/api\/site-builder\/sessions(?:\/([^/]+))?(?:\/(demo|contact|share|retry-generate))?$/);
  if (!match) return null;
  const sessionId = match[1];
  const action = match[2];

  try {
    if (!sessionId && method === 'POST') {
      const session = await createWizardSession({
        store,
        now,
        turnstileOk,
        idempotencyKey: text(body?.idempotencyKey, 80),
        brief: body?.brief ?? body,
        complete,
      });
      return { status: 200, payload: { ok: true, ...session } };
    }
    if (!sessionId) return { status: 404, payload: { code: 'NOT_FOUND' } };
    if (method === 'GET' && !action) {
      if (!store.has(sessionId)) return { status: 404, payload: { code: 'NOT_FOUND' } };
      const view = demoView(store, sessionId, now);
      return { status: 200, payload: { ok: true, ...publicSession(store.get(sessionId)), ...view } };
    }
    if (method === 'GET' && action === 'demo') {
      return { status: 200, payload: { ok: true, ...demoView(store, sessionId, now) } };
    }
    if (method === 'POST' && action === 'contact') {
      const session = attachContact(store, sessionId, now, body ?? {});
      return { status: 200, payload: { ok: true, ...session } };
    }
    if (method === 'POST' && action === 'share') {
      return { status: 200, payload: { ok: true, ...shareSession(store, sessionId, now) } };
    }
    if (method === 'POST' && action === 'retry-generate') {
      const session = await retryGenerate({ store, now, sessionId, complete });
      return { status: 200, payload: { ok: true, ...session } };
    }
    return { status: 404, payload: { code: 'NOT_FOUND' } };
  } catch (error) {
    const code = error instanceof Error ? error.message : 'BUILDER_FAILED';
    return { status: WIZARD_ERRORS[code] ?? 500, payload: { code } };
  }
}
