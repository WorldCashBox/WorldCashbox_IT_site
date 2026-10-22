export interface ContactFormPayload {
  name: string;
  phone: string;
  email?: string;
  message?: string;
  /** Тема заявки: сайт / CRM / бот / разработка / другое */
  topic?: string;
  /** Уточнение для «Своя разработка» / «Другое» */
  topicDetail?: string;
  /** Страница или услуга, с которой пришла заявка */
  source?: string;
  /** Переписка из AI-конструктора; принимается и очищается сервером */
  builderBrief?: Array<{ role: 'user' | 'assistant'; content: string }>;
  /** Структурированный черновик лендинга */
  builderDraft?: unknown;
  /** Honeypot — должно оставаться пустым */
  website?: string;
  /** IANA-зона из браузера; подставляется автоматически */
  timeZone?: string;
}

function detectTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

const CONTACT_API = import.meta.env.PUBLIC_CONTACT_API_URL ?? '/api/contact';
const REQUEST_TIMEOUT_MS = 20_000;

export async function submitContactForm(payload: ContactFormPayload): Promise<void> {
  if (payload.website) {
    throw new Error('SPAM');
  }

  const response = await fetch(CONTACT_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({ ...payload, timeZone: payload.timeZone ?? detectTimeZone() }),
  });

  if (response.status === 503) {
    throw new Error('NOT_CONFIGURED');
  }

  if (!response.ok) {
    throw new Error(`Contact API: HTTP ${response.status}`);
  }

  const data = (await response.json()) as { ok?: boolean; error?: string };
  if (data.error === 'NOT_CONFIGURED') {
    throw new Error('NOT_CONFIGURED');
  }

  if (!data.ok) {
    throw new Error(data.error ?? 'Contact API error');
  }
}
