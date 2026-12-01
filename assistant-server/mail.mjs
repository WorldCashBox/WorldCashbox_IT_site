import nodemailer from 'nodemailer';

let transporter;
let transporterKey = '';

function getMailConfig() {
  const smtpUser = (process.env.SMTP_USER ?? '').trim();
  return {
    smtpHost: (process.env.SMTP_HOST ?? '').trim(),
    smtpPort: Number(process.env.SMTP_PORT ?? 465),
    smtpSecure: (process.env.SMTP_SECURE ?? 'true').toLowerCase() !== 'false',
    smtpUser,
    smtpPass: (process.env.SMTP_PASS ?? '').trim(),
    contactTo: (process.env.CONTACT_TO ?? smtpUser).trim(),
    contactFrom: (process.env.CONTACT_FROM ?? smtpUser).trim(),
    contactSubject: (process.env.CONTACT_SUBJECT ?? 'Заявка с digital.worldcashbox.ru').trim(),
  };
}

function isMailConfigured() {
  const { smtpHost, smtpUser, smtpPass, contactTo } = getMailConfig();
  return Boolean(smtpHost && smtpUser && smtpPass && contactTo);
}

function getTransporter() {
  const { smtpHost, smtpPort, smtpSecure, smtpUser, smtpPass } = getMailConfig();
  const key = `${smtpHost}:${smtpPort}:${smtpUser}:${smtpPass}`;

  if (!transporter || transporterKey !== key) {
    transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    transporterKey = key;
  }

  return transporter;
}

function buildPlainText(payload) {
  const lines = [
    'Новая заявка с сайта digital.worldcashbox.ru',
    '',
    `Имя: ${payload.name}`,
    `Телефон: ${payload.phone}`,
  ];

  if (payload.topicLabel || payload.topic) {
    lines.push(`Тема: ${payload.topicLabel || payload.topic}`);
  }
  if (payload.topicDetail) lines.push(`Уточнение: ${payload.topicDetail}`);
  if (payload.email) lines.push(`Email: ${payload.email}`);
  if (payload.source) lines.push(`Страница: ${payload.source}`);
  if (payload.clientTime) lines.push(`Время клиента на момент заявки: ${payload.clientTime}`);
  if (payload.message) lines.push('', 'Комментарий:', payload.message);
  if (payload.builderBrief?.length) {
    lines.push(
      '',
      'AI-бриф:',
      ...payload.builderBrief.map(
        (turn) => `${turn.role === 'user' ? 'Клиент' : 'AI'}: ${turn.content}`,
      ),
    );
  }
  if (payload.builderDraft) {
    lines.push('', 'JSON черновика:', JSON.stringify(payload.builderDraft, null, 2));
  }

  lines.push('', `Время: ${new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Vladivostok' })}`);
  return lines.join('\n');
}

function toHtml(text) {
  return text
    .split('\n')
    .map((line) =>
      line
        ? `<p>${line
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')}</p>`
        : '<br>',
    )
    .join('');
}

async function deliver({ subject, text, replyTo }) {
  const { contactTo, contactFrom } = getMailConfig();
  await getTransporter().sendMail({
    from: contactFrom,
    to: contactTo,
    replyTo: replyTo || undefined,
    subject,
    text,
    html: toHtml(text),
  });
}

export async function sendContactEmail(payload) {
  if (!isMailConfigured()) return false;

  const { contactSubject } = getMailConfig();
  const parts = [contactSubject];
  if (payload.topicLabel) parts.push(payload.topicLabel);
  else if (payload.source) parts.push(payload.source);

  await deliver({
    subject: parts.join(' — '),
    text: buildPlainText(payload),
    replyTo: payload.email,
  });

  return true;
}

const WIZARD_CHANNELS = {
  phone: 'Телефон',
  telegram: 'Telegram',
  max: 'MAX',
  vk: 'VK',
  email: 'Email',
};

export function buildWizardLeadText({ brief, contact, draft }) {
  const lines = [
    'Новая заявка из конструктора сайта digital.worldcashbox.ru/create',
    '',
    `Контакт (${WIZARD_CHANNELS[contact.channel] ?? contact.channel}): ${contact.value}`,
    '',
    `Компания: ${brief.companyName || '—'}`,
    `Сфера: ${brief.niche || '—'}`,
    `Город: ${brief.city || '—'}`,
    `Услуги: ${brief.offerings || '—'}`,
  ];
  if (brief.prompt) lines.push('', 'Описание от клиента:', brief.prompt);
  if (draft?.hero?.headline) {
    lines.push('', `Черновик: «${draft.hero.headline}»`);
    if (draft.hero.subheadline) lines.push(draft.hero.subheadline);
  }
  lines.push('', `Время: ${new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Vladivostok' })}`);
  return lines.join('\n');
}

export async function sendWizardLeadEmail(session) {
  if (!isMailConfigured()) return false;
  const { brief, lead, draft } = session;
  const contact = lead?.contact;
  if (!contact) return false;
  const extraContact = contact.replyContact ? `\nТелефон/email для заявки: ${contact.replyContact}` : '';

  await deliver({
    subject: `Заявка из конструктора сайта — ${brief?.companyName || brief?.niche || 'без названия'}`,
    text: buildWizardLeadText({ brief: brief ?? {}, contact, draft }) + extraContact,
    replyTo: contact.channel === 'email' ? contact.value : contact.replyContact?.includes('@') ? contact.replyContact : undefined,
  });
  return true;
}

export { isMailConfigured };
