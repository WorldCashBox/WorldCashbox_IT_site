const API_BASE = import.meta.env.PUBLIC_ASSISTANT_API_URL ?? '/api/assistant';
const REQUEST_TIMEOUT_MS = 15_000;

export type Mood = 'happy' | 'neutral' | 'thinking';

export type AssistantSuggestion = {
  id: string;
  label: string;
};

export type AssistantReply = {
  id: string;
  answer: string;
  audioFile: string;
  mood: Mood;
};

export type AssistantSuggestionsResponse = {
  welcome: string;
  suggestions: AssistantSuggestion[];
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    ...init,
  });

  if (!response.ok) {
    throw new Error(`Assistant API error: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export function fetchSuggestions(): Promise<AssistantSuggestionsResponse> {
  return request<AssistantSuggestionsResponse>('/suggestions');
}

export function sendMessage(message: string): Promise<AssistantReply> {
  return request<AssistantReply>('/chat', {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}
