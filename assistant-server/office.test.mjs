import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { officeBody, officeQueue, wizardId } from './office.mjs';
import { wizardContactPayload } from './wizard-crm.mjs';

test('builder email without phone, stable identity by session and contact', () => {
  const session = {sessionId:'a', brief:{niche:'Test'}, lead:{contact:{channel:'email',value:'a@example.org'}}};
  const id = wizardId(session);
  const body = officeBody(wizardContactPayload(session), id);
  assert.equal(body.phone, '');
  assert.equal(body.email, 'a@example.org');
  assert.equal(body.consent, null);
  assert.equal(wizardId(structuredClone(session)), id);
  session.lead.contact.value = 'b@example.org';
  assert.notEqual(wizardId(session), id);
});

test('retry same contact after restart and remove only on acknowledgement', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'office-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const attempts = [];
  const post = async (url, opts) => {
    attempts.push(opts.body);
    return {ok:attempts.length > 1, json:async () => ({id:'saved',created:false})};
  };
  officeQueue(dir,'test',post).enqueue({name:'Test',phone:'1234567890',message:'hello'});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(readdirSync(dir).length,1);
  await officeQueue(dir,'test',post).flush();
  assert.equal(attempts.length,2);
  assert.equal(attempts[0],attempts[1]);
  assert.equal(JSON.parse(attempts[0]).comment,'hello');
  assert.equal(readdirSync(dir).length,0);
});
