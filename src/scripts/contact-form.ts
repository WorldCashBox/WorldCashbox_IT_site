export interface ContactFormPayload {
  name: string;
  phone: string;
  email?: string;
  message?: string;
  /** Страница или услуга, с которой пришла заявка */
  source?: string;
  /** Honeypot — должно оставаться пустым */
  website?: string;
}

const WEB3FORMS_ACCESS_KEY = import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEY?.trim();
const CONTACT_API = import.meta.env.PUBLIC_CONTACT_API_URL ?? '/api/contact';
const WEB3FORMS_URL = 'https://api.web3forms.com/submit';
const REQUEST_TIMEOUT_MS = 20_000;

async function submitViaWeb3Forms(payload: ContactFormPayload): Promise<void> {
  if (!WEB3FORMS_ACCESS_KEY) {
    throw new Error('NOT_CONFIGURED');
  }

  const body = new FormData();
  body.append('access_key', WEB3FORMS_ACCESS_KEY);
  body.append('subject', 'Заявка с сайта WorldCashbox24');
  body.append('from_name', 'WorldCashbox24');
  body.append('name', payload.name);
  body.append('phone', payload.phone);

  if (payload.email) {
    body.append('email', payload.email);
  }

  const messageParts: string[] = [];
  if (payload.message) messageParts.push(payload.message);
  if (payload.source) messageParts.push(`Страница: ${payload.source}`);
  if (messageParts.length > 0) {
    body.append('message', messageParts.join('\n\n'));
  }

  body.append('botcheck', '');

  const response = await fetch(WEB3FORMS_URL, {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const text = await response.text();
  let data: { success?: boolean; message?: string };

  try {
    data = JSON.parse(text) as { success?: boolean; message?: string };
  } catch {
    throw new Error('WEB3FORMS_BLOCKED');
  }

  if (!response.ok || !data.success) {
    throw new Error(data.message ?? `Web3Forms: HTTP ${response.status}`);
  }
}

async function submitViaBackend(payload: ContactFormPayload): Promise<void> {
  const response = await fetch(CONTACT_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify(payload),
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

export async function submitContactForm(payload: ContactFormPayload): Promise<void> {
  if (payload.website) {
    throw new Error('SPAM');
  }

  if (WEB3FORMS_ACCESS_KEY) {
    try {
      await submitViaWeb3Forms(payload);
      return;
    } catch (error) {
      console.warn('[contact-form] Web3Forms failed, trying backend:', error);
    }
  }

  await submitViaBackend(payload);
}
