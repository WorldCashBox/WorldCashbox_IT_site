const API_BASE = import.meta.env.PUBLIC_ASSISTANT_API_URL ?? '/api/assistant';
const REQUEST_TIMEOUT_MS = 120_000;

export type Mood = 'happy' | 'neutral' | 'thinking';

export type LipSyncData = {
  metadata: { soundFile: string; duration: number };
  mouthCues: { start: number; end: number; value: string }[];
};

export type AssistantSuggestion = {
  id: string;
  label: string;
};

export type AssistantReply = {
  id: string;
  answer: string;
  audioFile: string | null;
  mood: Mood;
  audioBase64?: string;
  lipsync?: LipSyncData;
};

export type AssistantSuggestionsResponse = {
  name?: string;
  welcome: string;
  suggestions: AssistantSuggestion[];
};

export type ChatHistoryTurn = {
  role: 'user' | 'assistant';
  content: string;
};

function mergeSignals(external?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  if (!external) return timeoutSignal;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([external, timeoutSignal]);
  }
  return external;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    signal: mergeSignals(init?.signal ?? undefined),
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

export function sendMessage(
  message: string,
  history: ChatHistoryTurn[] = [],
  signal?: AbortSignal,
): Promise<AssistantReply> {
  return request<AssistantReply>('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, history }),
    signal,
  });
}
