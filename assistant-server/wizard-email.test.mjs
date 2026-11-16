import test from 'node:test';
import assert from 'node:assert/strict';
import { createWizardEmailQueue } from './wizard-email.mjs';
import { sendWizardLeadEmail, sendContactEmail } from './mail.mjs';
import nodemailer from 'nodemailer';

test('mail queue waits for contact, retries failure, persists success and skips duplicates after reload', async () => {
  const session = { lead: { contact: null } };
  const store = new Map([['test', session]]);
  let sends = 0;
  let saved;
  const send = async () => { if (++sends === 1) throw new Error('SMTP down'); return true; };
  const flush = createWizardEmailQueue({ store, send, persist: () => { saved = JSON.stringify([...store]); }, onError() {} });
  await flush();
  assert.equal(sends, 0);
  session.lead.contact = { channel: 'telegram', value: '@test' };
  await flush();
  assert.equal(session.lead.emailedFor, undefined);
  await flush();
  assert.equal(session.lead.emailedFor, 'telegram:@test');
  const restored = new Map(JSON.parse(saved));
  await createWizardEmailQueue({ store: restored, send, persist() {} })();
  assert.equal(sends, 2);
  session.lead.contact = { channel: 'email', value: 'test@example.com' };
  await flush();
  assert.equal(sends, 3);
});

test('concurrent flush and changed contact cannot mark the new contact delivered', async () => {
  const session = { lead: { contact: { channel: 'telegram', value: '@old' } } };
  let release;
  const sent = [];
  const flush = createWizardEmailQueue({ store: new Map([['test', session]]), persist() {}, send: async (snapshot) => {
    sent.push(snapshot.lead.contact.value);
    await new Promise((resolve) => { release = resolve; });
    return true;
  } });
  const first = flush();
  await flush();
  session.lead.contact = { channel: 'telegram', value: '@new' };
  release();
  await first;
  assert.equal(session.lead.emailedFor, 'telegram:@old');
  const second = flush();
  release();
  await second;
  assert.deepEqual(sent, ['@old', '@new']);
});

test('wizard and ordinary mail preserve Russian text, reply address and HTML escaping', async (t) => {
  const messages = [];
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail: async (message) => { messages.push(message); } }));
  for (const [key, value] of Object.entries({ SMTP_HOST: 'localhost', SMTP_USER: 'test@example.com', SMTP_PASS: 'test', CONTACT_TO: 'recipient@example.com', CONTACT_SUBJECT: 'Заявка с сайта' })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  assert.equal(await sendWizardLeadEmail({ lead: {} }), false);
  await sendWizardLeadEmail({ brief: { companyName: 'Тест Кофе', city: 'Пермь', prompt: '<кофе & чай>' }, lead: { contact: { channel: 'email', value: 'client@example.com' } }, draft: { hero: { headline: 'Кофе на ходу' } } });
  assert.equal(messages[0].subject, 'Заявка из конструктора сайта — Тест Кофе');
  assert.equal(messages[0].replyTo, 'client@example.com');
  assert.match(messages[0].text, /Город: Пермь\n/);
  assert.match(messages[0].text, /Черновик: «Кофе на ходу»/);
  assert.match(messages[0].html, /&lt;кофе &amp; чай&gt;/);
  await sendContactEmail({ name: 'Тест', phone: '+79990000000', topicLabel: 'Сайт' });
  assert.equal(messages[1].subject, 'Заявка с сайта — Сайт');
  assert.match(messages[1].text, /Имя: Тест/);
});
