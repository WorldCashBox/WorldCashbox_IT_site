import test from 'node:test';
import assert from 'node:assert/strict';
import { createWizardCrmQueue, wizardContactPayload } from './wizard-crm.mjs';

const session = () => ({ brief: { companyName: 'TEST', city: 'Владивосток', prompt: 'Сайт компании' }, draft: { hero: { headline: 'TEST draft' } }, lead: { contact: null, status: 'pending', attempts: 0 } });

test('CRM waits for contact, retries failed channel only and remembers delivery across restart', async () => {
  const row = session();
  const store = new Map([['test', row]]);
  let saby = 0, bitrix = 0, saved;
  const senders = { saby: async () => { saby++; return true; }, bitrix: async () => { if (++bitrix === 1) throw Error('offline'); return true; } };
  const flush = createWizardCrmQueue({ store, senders, persist() { saved = JSON.stringify([...store]); }, onError() {} });
  await flush();
  assert.equal(saby, 0);
  row.lead.contact = { channel: 'email', value: 'test@example.com' };
  await flush();
  assert.equal(row.lead.status, 'pending');
  await flush();
  assert.equal(row.lead.status, 'synced');
  assert.equal(saby, 1);
  assert.equal(bitrix, 2);
  await createWizardCrmQueue({ store: new Map(JSON.parse(saved)), senders, persist() {} })();
  assert.equal(saby, 1);
  assert.equal(bitrix, 2);
});

test('concurrent requests and contact changes cannot mark a different contact as delivered', async () => {
  const row = session(); row.lead.contact = { channel: 'phone', value: '+74232799759' };
  let release, sends = 0;
  const flush = createWizardCrmQueue({ store: new Map([['test', row]]), persist() {}, senders: { saby: async () => { sends++; await new Promise(resolve => { release = resolve; }); return true; } } });
  const first = flush(); await flush();
  row.lead.contact = { channel: 'email', value: 'test@example.com' };
  release(); await first;
  assert.equal(sends, 1);
  assert.equal(row.lead.status, 'pending');
  const second = flush(); release(); await second;
  assert.equal(sends, 2);
  assert.equal(row.lead.status, 'synced');
});

test('Saby payload preserves source, messenger, brief and generated draft without inventing phone', () => {
  const row = session(); row.lead.contact = { channel: 'telegram', value: '@test', replyContact: 'test@example.com' };
  const payload = wizardContactPayload(row);
  assert.equal(payload.email, 'test@example.com');
  assert.equal(payload.phone, undefined);
  assert.equal(payload.source, '/create');
  assert.match(payload.message, /telegram: @test/);
  assert.match(payload.message, /Владивосток/);
  assert.deepEqual(payload.builderDraft, row.draft);
});
