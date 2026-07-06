const WEB3FORMS_URL = 'https://api.web3forms.com/submit';
const ACCESS_KEY = (process.env.WEB3FORMS_ACCESS_KEY ?? process.env.PUBLIC_WEB3FORMS_ACCESS_KEY ?? '').trim();

export function isWeb3FormsConfigured() {
  return Boolean(ACCESS_KEY);
}

export async function sendViaWeb3Forms(payload) {
  if (!ACCESS_KEY) return false;

  const messageParts = [];
  if (payload.message) messageParts.push(payload.message);
  if (payload.source) messageParts.push(`Страница: ${payload.source}`);

  const body = {
    access_key: ACCESS_KEY,
    subject: 'Заявка с сайта WorldCashbox24',
    from_name: 'WorldCashbox24',
    name: payload.name,
    phone: payload.phone,
    email: payload.email || undefined,
    message: messageParts.length > 0 ? messageParts.join('\n\n') : undefined,
    botcheck: '',
  };

  const response = await fetch(WEB3FORMS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let data;

  try {
    data = JSON.parse(text);
  } catch {
    console.error('Web3Forms non-JSON response:', response.status, text.slice(0, 200));
    throw new Error('WEB3FORMS_BLOCKED');
  }

  if (!response.ok || !data.success) {
    console.error('Web3Forms error:', response.status, data);
    return false;
  }

  return true;
}
