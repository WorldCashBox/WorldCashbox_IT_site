import test from 'node:test';
import assert from 'node:assert/strict';
import { chatWithAssistant, checkAssistantHealth } from './assistant-ai.mjs';

function setup(t) {
  for (const [key, value] of Object.entries({ ASSISTANT_PROVIDER: 'groq', GROQ_API_KEY: 'test-key', GROQ_HTTP_PROXY: '', GROQ_ASSISTANT_MODELS: 'first,second' })) {
    const old = process.env[key];
    process.env[key] = value;
    t.after(() => old === undefined ? delete process.env[key] : process.env[key] = old);
  }
}

test('assistant retries a failed model and keeps trusted system and bounded history without JSON mode', async t => {
  setup(t);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push(body);
    return requests.length === 1 ? { ok: false, status: 429 } : { ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: 'Ответ про CRM' } }] }) };
  });
  const answer = await chatWithAssistant({ system: 'Trusted knowledge', user: 'Question', history: [null, { role: 'system', content: 'untrusted' }, { role: 'user', content: 'x'.repeat(700) }] });
  assert.equal(answer, 'Ответ про CRM');
  assert.deepEqual(requests.map(r => r.model), ['first', 'second']);
  assert.deepEqual(requests[1].messages.map(m => m.role), ['system', 'user', 'user']);
  assert.equal(requests[1].messages[1].content.length, 500);
  assert.equal(requests[1].messages[0].content, 'Trusted knowledge');
  assert.equal(requests[1].response_format, undefined);
});

test('empty responses fail so server can fall back to FAQ', async t => {
  setup(t);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, text: async () => '{"choices":[]}' }));
  await assert.rejects(chatWithAssistant({ system: 'system', user: 'question' }), /GROQ_ASSISTANT_UNAVAILABLE/);
});

test('health checks actual Groq connectivity and configured model availability', async t => {
  setup(t);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, text: async () => '{"data":[{"id":"second"}]}' }));
  assert.deepEqual(await checkAssistantHealth(), { provider: 'groq', ok: true });
  process.env.GROQ_ASSISTANT_MODELS = 'missing';
  assert.deepEqual(await checkAssistantHealth(), { provider: 'groq', ok: false });
});
