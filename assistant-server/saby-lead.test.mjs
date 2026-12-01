import test from 'node:test';
import assert from 'node:assert/strict';
import { createSabyLeadFromContact } from './saby-lead.mjs';

test('Saby accepts email without phone and includes source and responsible in the request', async t => {
  for (const [k,v] of Object.entries({ SABY_ENABLED:'true', SABY_LOGIN:'test', SABY_PASSWORD:'test', SABY_REGULAMENT_ID:'161304', SABY_RESPONSIBLE_ID:'456' })) {
    const old = process.env[k]; process.env[k] = v;
    t.after(() => { if (old === undefined) delete process.env[k]; else process.env[k] = old; });
  }
  let lead;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.method === 'СБИС.Аутентифицировать') return Response.json({ result: 'test-session' });
    lead = body.params.Лид;
    return Response.json({ result: { d: { '@Документ': 42 } } });
  });
  const result = await createSabyLeadFromContact({ name:'TEST', email:'test@example.com', source:'/create', message:'TEST brief' });
  assert.equal(result.ok, true);
  assert.equal(lead.d.КонтактноеЛицо.d.email, 'test@example.com');
  assert.equal(lead.d.КонтактноеЛицо.d.Телефон, undefined);
  assert.equal(lead.d.Ответственный, '456');
  assert.match(lead.d.Примечание, /\/create/);
  assert.match(lead.d.Примечание, /TEST brief/);
});
