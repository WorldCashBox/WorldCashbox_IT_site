/**
 * Saby CRM: auth + CRMLead.insertRecord (same flow as worldcashbox.ru /lib/saby.ts).
 * Env: SABY_ENABLED=true, SABY_LOGIN, SABY_PASSWORD, SABY_REGULAMENT_ID and/or SABY_THEME_NAME.
 */

const AUTH_URL = (process.env.SABY_AUTH_URL || 'https://online.sbis.ru/auth/service/').replace(/\/?$/, '/');
const SERVICE_URL = (process.env.SABY_SERVICE_URL || 'https://online.sbis.ru/service/').replace(/\/?$/, '/');

let sessionCache = null;
let authInflight = null;
const SESSION_TTL_MS = 18 * 60 * 60 * 1000;

export function isSabyConfigured() {
  const enabled = (process.env.SABY_ENABLED || '').toLowerCase() === 'true';
  if (!enabled) return false;
  const login = (process.env.SABY_LOGIN || '').trim();
  const password = (process.env.SABY_PASSWORD || '').trim();
  const reg = (process.env.SABY_REGULAMENT_ID || '').trim();
  const theme = (process.env.SABY_THEME_NAME || '').trim();
  return Boolean(login && password && (reg || theme));
}

export function normalizeSabyPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('8')) digits = `7${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('77')) digits = digits.slice(1);
  if (digits.length === 10) digits = `7${digits}`;
  return digits;
}

async function rpc(url, method, params, headers = {}) {
  const body = JSON.stringify({
    jsonrpc: '2.0',
    protocol: 2,
    method,
    params,
    id: 0,
  });
  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
    headers: {
      'Content-Type': 'application/json-rpc; charset=utf-8',
      Accept: 'application/json-rpc',
      ...headers,
    },
    body,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Saby non-JSON (${res.status}): ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    const msg = data?.error?.message || text.slice(0, 200);
    throw new Error(`Saby HTTP ${res.status}: ${msg}`);
  }
  if (data.error) {
    const msg = data.error.message || data.error.data?.message || JSON.stringify(data.error);
    throw new Error(`Saby RPC: ${msg}`);
  }
  return data.result;
}

async function authenticate() {
  const login = (process.env.SABY_LOGIN || '').trim();
  const password = (process.env.SABY_PASSWORD || '').trim();
  if (!login || !password) throw new Error('SABY_LOGIN / SABY_PASSWORD not set');

  const result = await rpc(AUTH_URL, 'СБИС.Аутентифицировать', {
    Параметр: { Логин: login, Пароль: password },
  });

  const token = result?.sessionId || result?.token || result;
  if (!token || typeof token !== 'string') {
    throw new Error('Saby auth: empty session');
  }
  return token;
}

async function getSessionId() {
  const now = Date.now();
  if (sessionCache && sessionCache.until > now) return sessionCache.sessionId;
  if (!authInflight) {
    authInflight = (async () => {
      const sessionId = await authenticate();
      sessionCache = { sessionId, until: Date.now() + SESSION_TTL_MS };
      return sessionId;
    })().finally(() => {
      authInflight = null;
    });
  }
  return authInflight;
}

function invalidateSession() {
  sessionCache = null;
}

async function getReglamentId(sessionId) {
  const theme = (process.env.SABY_THEME_NAME || '').trim();
  const regRaw = (process.env.SABY_REGULAMENT_ID || '').trim();

  // Prefer explicit reglament ID (stable); theme lookup is fallback
  if (regRaw) {
    if (!/^\d+$/.test(regRaw)) {
      throw new Error(`SABY_REGULAMENT_ID must be integer, got: ${regRaw}`);
    }
    return Number(regRaw);
  }

  if (theme) {
    const result = await rpc(
      SERVICE_URL,
      'CRMLead.getCRMThemeByName',
      { НаименованиеТемы: theme },
      { 'X-SBISSessionID': sessionId },
    );
    const id = result?.d?.Регламент;
    if (!id) throw new Error(`Saby theme "${theme}" not found or has no reglament`);
    return Number(id);
  }

  throw new Error('Set SABY_REGULAMENT_ID or SABY_THEME_NAME');
}

/**
 * @param {{ name: string, phone: string, email?: string, message?: string, source?: string, topic?: string, topicLabel?: string, topicDetail?: string }} payload
 * @returns {Promise<{ ok: true, leadId?: string|number } | { ok: false, error: string }>}
 */
export async function createSabyLeadFromContact(payload) {
  if (!isSabyConfigured()) {
    return { ok: false, error: 'Saby not configured' };
  }

  const phone = normalizeSabyPhone(payload.phone);
  const email = typeof payload.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) ? payload.email : '';
  if ((!phone || phone.length < 10) && !email) {
    return { ok: false, error: 'Saby requires a valid phone or email' };
  }

  const noteParts = [
    'Источник: digital.worldcashbox.ru',
    (payload.topicLabel || payload.topic) && `Тема: ${payload.topicLabel || payload.topic}`,
    payload.topicDetail && `Уточнение: ${payload.topicDetail}`,
    payload.source && `Страница: ${payload.source}`,
    payload.clientTime && `Время клиента на момент заявки: ${payload.clientTime}`,
    payload.message && `Комментарий: ${payload.message}`,
    payload.builderBrief?.length &&
      `AI-бриф:\n${payload.builderBrief
        .map((turn) => `${turn.role === 'user' ? 'Клиент' : 'AI'}: ${turn.content}`)
        .join('\n')}`,
    payload.builderDraft && `JSON черновика:\n${JSON.stringify(payload.builderDraft)}`,
  ].filter(Boolean);

  const contactD = {
    ФИО: payload.name,
  };
  const contactS = {
    ФИО: 'Строка',
  };
  if (phone && phone.length >= 10) {
    contactD.Телефон = phone;
    contactS.Телефон = 'Строка';
  }
  if (email) {
    contactD.email = email;
    contactS.email = 'Строка';
  }

  async function insertOnce(sessionId) {
    const reglamentId = await getReglamentId(sessionId);
    const leadD = {
      Регламент: reglamentId,
      КонтактноеЛицо: { d: contactD, s: contactS },
      Примечание: noteParts.join('\n'),
      Источник: 0,
    };
    const leadS = {
      Регламент: 'Число целое',
      КонтактноеЛицо: 'Запись',
      Примечание: 'Строка',
      Источник: 'Число целое',
    };

    const responsible = (process.env.SABY_RESPONSIBLE_ID || '').trim();
    if (responsible && responsible !== '67890' && responsible !== '123') {
      leadD.Ответственный = responsible;
      leadS.Ответственный = 'Строка';
    }

    return rpc(
      SERVICE_URL,
      'CRMLead.insertRecord',
      { Лид: { d: leadD, s: leadS } },
      { 'X-SBISSessionID': sessionId },
    );
  }

  try {
    let sessionId = await getSessionId();
    let result;
    try {
      result = await insertOnce(sessionId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/401|сесси|session|авториз/i.test(msg)) {
        invalidateSession();
        sessionId = await getSessionId();
        result = await insertOnce(sessionId);
      } else {
        throw err;
      }
    }

    const d = result?.d ?? result;
    const leadId = d?.['@Документ'] || d?.ИдентификаторДокумента;
    if (d?.Errors?.length) {
      const softOnly = d.Errors.every((e) => e.code === 5 || e.code === 7);
      if (!softOnly || !leadId) {
        const errors = d.Errors.map((e) => e.msg || e.message || JSON.stringify(e)).join('; ');
        throw new Error(`Saby lead errors: ${errors}`);
      }
    }
    if (!leadId) {
      throw new Error(`Saby lead not created: ${d?.Состояние || 'unknown'}`);
    }

    const responsibleId = d?.Ответственный || undefined;
    console.info(`[digital contact] Saby lead created @Документ=${leadId}; responsible=${responsibleId || 'unassigned'}`);
    return { ok: true, leadId, responsibleId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[digital contact] Saby failed:', msg);
    return { ok: false, error: msg };
  }
}
