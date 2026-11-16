import { groqFetch, groqCompletionsUrl } from './groq-http.mjs';
import { chatWithOllama, checkOllamaHealth, warmupOllama } from './ollama.mjs';

function provider() {
  return (process.env.ASSISTANT_PROVIDER ?? (process.env.GROQ_API_KEY ? 'groq' : 'ollama')).trim();
}

function models() {
  return (process.env.GROQ_ASSISTANT_MODELS ?? 'openai/gpt-oss-20b,openai/gpt-oss-120b')
    .split(',').map(value => value.trim()).filter(Boolean);
}

export async function chatWithAssistant({ system, user, history = [] }) {
  if (provider() === 'ollama') return chatWithOllama({ system, user, history });
  if (provider() !== 'groq') throw new Error('UNKNOWN_ASSISTANT_PROVIDER');
  const key = (process.env.GROQ_API_KEY ?? '').trim();
  if (!key) throw new Error('GROQ_NOT_CONFIGURED');
  const prior = Array.isArray(history) ? history.filter(turn => turn &&
    ['user', 'assistant'].includes(turn.role) && typeof turn.content === 'string')
    .slice(-6).map(turn => ({ role: turn.role, content: turn.content.trim().slice(0, 500) })) : [];
  for (const model of models()) {
    try {
      const response = await groqFetch(groqCompletionsUrl(), {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(Number(process.env.GROQ_ASSISTANT_TIMEOUT_MS ?? 15000)),
        body: JSON.stringify({ model, temperature: 0.3, max_tokens: 1000,
          messages: [{ role: 'system', content: system }, ...prior, { role: 'user', content: user }] }),
      });
      if (!response.ok) throw new Error(`GROQ_HTTP_${response.status}`);
      const data = JSON.parse(await response.text());
      const answer = data?.choices?.[0]?.message?.content?.trim();
      if (!answer) throw new Error('GROQ_EMPTY_RESPONSE');
      return answer;
    } catch (error) {
      console.warn(`Groq assistant ${model} failed:`, error instanceof Error ? error.message : 'request failed');
    }
  }
  throw new Error('GROQ_ASSISTANT_UNAVAILABLE');
}

export async function checkAssistantHealth() {
  if (provider() === 'ollama') return { provider: 'ollama', ...await checkOllamaHealth() };
  if (provider() !== 'groq') return { provider: provider(), ok: false };
  const key = (process.env.GROQ_API_KEY ?? '').trim();
  if (!key) return { provider: 'groq', ok: false };
  try {
    const response = await groqFetch(groqCompletionsUrl().replace(/\/chat\/completions$/, '/models'), {
      headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { provider: 'groq', ok: false };
    const data = JSON.parse(await response.text());
    const available = new Set((data.data ?? []).map(item => item.id));
    return { provider: 'groq', ok: models().some(model => available.has(model)) };
  } catch { return { provider: 'groq', ok: false }; }
}

export async function warmupAssistant() {
  if (provider() === 'ollama') await warmupOllama();
}
