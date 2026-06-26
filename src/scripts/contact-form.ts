export interface ContactFormPayload {
  name: string;
  phone: string;
  email?: string;
  message?: string;
  /** Страница или услуга, с которой пришла заявка */
  source?: string;
}

function getBitrixWebhookBase(): string | undefined {
  const raw = import.meta.env.PUBLIC_BITRIX24_WEBHOOK_URL?.trim();
  if (!raw) return undefined;
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export async function submitContactForm(payload: ContactFormPayload): Promise<void> {
  const bitrixBase = getBitrixWebhookBase();

  if (bitrixBase) {
    const fields: Record<string, unknown> = {
      TITLE: `Заявка с сайта: ${payload.name}`,
      NAME: payload.name,
      PHONE: [{ VALUE: payload.phone, VALUE_TYPE: 'WORK' }],
      COMMENTS: [payload.source ? `Страница: ${payload.source}` : '', payload.message, payload.email ? `Email: ${payload.email}` : '']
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

    const data = (await response.json()) as { result?: number; error?: string; error_description?: string };
    if (data.error) {
      throw new Error(data.error_description ?? data.error);
    }

    return;
  }

  const genericUrl = import.meta.env.PUBLIC_CONTACT_WEBHOOK_URL?.trim();
  if (genericUrl) {
    const response = await fetch(genericUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: payload.source ?? 'worldcashbox24.ru',
        page: payload.source,
        ...payload,
      }),
    });

    if (!response.ok) {
      throw new Error(`Webhook: HTTP ${response.status}`);
    }

    return;
  }

  throw new Error('NOT_CONFIGURED');
}
