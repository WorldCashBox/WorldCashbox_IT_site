import {
  fetchSuggestions,
  sendMessage,
  type AssistantReply,
  type AssistantSuggestion,
  type ChatHistoryTurn,
} from '@/scripts/assistant/api';
import { AssistantAudio } from '@/scripts/assistant/audio';
import type { AssistantAvatar } from '@/scripts/assistant/avatar';
import { initAssistantShell } from '@/scripts/assistant/shell-animation';
import { METRIKA_GOALS, reachMetrikaGoal } from '@/scripts/metrika';
import { ASSISTANT } from '@/data/site';

type MessageRole = 'assistant' | 'user';
type AssistantUiState = 'idle' | 'thinking' | 'speaking';

type ChatMessage = {
  role: MessageRole;
  text: string;
  isError?: boolean;
};

const THINKING_DELAY_MS = 600;
const FALLBACK_AUDIO = 'fallback';
const ASSISTANT_MOBILE_QUERY = '(max-width: 640px)';
const CHAT_STORAGE_KEY = 'wcb-assistant-chat';
const MAX_HISTORY_TURNS = 6;

function resolveAssistantContactHref(): string {
  if (document.getElementById('contact')) return '#contact';
  if (document.getElementById('lead')) return '#lead';
  return '/#contact';
}

function loadPersistedMessages(): ChatMessage[] | null {
  try {
    const raw = sessionStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChatMessage[];
    if (!Array.isArray(parsed) || !parsed.length) return null;
    return parsed.filter(
      (message) =>
        (message.role === 'assistant' || message.role === 'user') && typeof message.text === 'string',
    );
  } catch {
    return null;
  }
}

function persistMessages(items: ChatMessage[]) {
  try {
    sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // sessionStorage quota or private mode
  }
}

function buildHistoryForApi(items: ChatMessage[]): ChatHistoryTurn[] {
  return items
    .filter((message) => !message.isError)
    .map((message) => ({ role: message.role, content: message.text }))
    .slice(-MAX_HISTORY_TURNS);
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

const STATE_LABELS: Record<AssistantUiState, string> = {
  idle: 'Онлайн',
  thinking: 'Думает…',
  speaking: 'Отвечает',
};

export function initAssistantWidget(root: HTMLElement): () => void {
  const shell = root.querySelector<HTMLElement>('#assistant-shell');
  const toggle = root.querySelector<HTMLButtonElement>('#assistant-toggle');
  const panel = root.querySelector<HTMLElement>('#assistant-panel');
  const closeBtn = root.querySelector<HTMLButtonElement>('#assistant-close');
  const messagesEl = root.querySelector<HTMLElement>('#assistant-messages');
  const suggestionsEl = root.querySelector<HTMLElement>('#assistant-suggestions');
  const suggestionsWrap = root.querySelector<HTMLElement>('.assistant-suggestions-wrap');
  const form = root.querySelector<HTMLFormElement>('#assistant-form');
  const input = root.querySelector<HTMLInputElement>('#assistant-input');
  const sendBtn = root.querySelector<HTMLButtonElement>('#assistant-send');
  const stopBtn = root.querySelector<HTMLButtonElement>('#assistant-stop');
  const voiceBtn = root.querySelector<HTMLButtonElement>('#assistant-voice-toggle');
  const statusPill = root.querySelector<HTMLElement>('#assistant-status-pill');
  const avatarWrap = root.querySelector<HTMLElement>('.assistant-avatar-wrap');
  const canvas = root.querySelector<HTMLCanvasElement>('#assistant-avatar-canvas');
  const voiceLabel = voiceBtn?.querySelector<HTMLElement>('.assistant-voice__label');

  if (!shell || !toggle || !panel || !messagesEl || !suggestionsEl || !form || !input || !canvas) {
    return () => undefined;
  }

  const shellController = initAssistantShell({ root, shell, toggle, panel });

  const audio = new AssistantAudio();
  let avatar: AssistantAvatar | null = null;
  let avatarPromise: Promise<AssistantAvatar> | null = null;
  let suggestions: AssistantSuggestion[] = [];
  let messages: ChatMessage[] = [];
  let busy = false;
  let speaking = false;
  let chatAbort: AbortController | null = null;
  let speakEnd: (() => void) | null = null;
  let opened = false;
  let assistantOpenTracked = false;
  let thinkingTimer: number | null = null;
  let previouslyFocused: HTMLElement | null = null;

  const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled])';

  const getPanelFocusable = () =>
    Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector)).filter(
      (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
    );

  const onPanelKeyDown = (event: KeyboardEvent) => {
    if (!opened) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closePanel();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = getPanelFocusable();
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const syncPanelModal = () => {
    const isMobile = window.matchMedia(ASSISTANT_MOBILE_QUERY).matches;
    panel.setAttribute('aria-modal', isMobile ? 'true' : 'false');
  };

  const onSuggestionsWheel = (event: WheelEvent) => {
    if (window.matchMedia(ASSISTANT_MOBILE_QUERY).matches) return;
    if (suggestionsEl.scrollWidth <= suggestionsEl.clientWidth + 1) return;
    event.preventDefault();
    suggestionsEl.scrollLeft += event.deltaY;
  };

  const setUiState = (state: AssistantUiState) => {
    if (statusPill) {
      statusPill.dataset.state = state;
      statusPill.textContent = STATE_LABELS[state];
    }
    if (state === 'thinking') {
      avatar?.setState('thinking', 'thinking');
    } else if (state === 'idle') {
      avatar?.setState('idle', 'neutral');
    }
  };

  const setControlsDisabled = (disabled: boolean) => {
    input.disabled = disabled;
    if (sendBtn) sendBtn.disabled = disabled;
    suggestionsEl.querySelectorAll<HTMLButtonElement>('.assistant-chip').forEach((chip) => {
      chip.disabled = disabled;
    });
  };

  const updateChatLayout = () => {
    const hasUserMessage = messages.some((message) => message.role === 'user');
    panel.classList.toggle('assistant-panel--chatting', hasUserMessage);
  };

  const updateStopVisibility = () => {
    if (!stopBtn) return;
    const visible = busy || speaking;
    stopBtn.classList.toggle('hidden', !visible);
    stopBtn.hidden = !visible;
  };

  const setSpeakingUi = (active: boolean) => {
    speaking = active;
    updateStopVisibility();
  };

  const endBusyState = () => {
    busy = false;
    chatAbort = null;
    form.removeAttribute('aria-busy');
    setControlsDisabled(false);
    renderSuggestions();
    updateStopVisibility();
  };

  const abortActiveRequest = () => {
    if (!chatAbort) return;
    chatAbort.abort();
    chatAbort = null;
    clearThinkingTimer();
    endBusyState();
    setUiState('idle');
    avatar?.setState('idle');
  };

  const finishSpeaking = () => {
    if (!speakEnd) return;
    const resolve = speakEnd;
    speakEnd = null;
    setSpeakingUi(false);
    avatar?.setState('idle');
    setUiState('idle');
    resolve();
  };

  const stopSpeaking = () => {
    if (!speaking) return;
    audio.stop();
    finishSpeaking();
  };

  const updateVoiceButton = () => {
    if (!voiceBtn) return;
    const enabled = audio.isEnabled();
    const label = enabled ? 'Озвучка включена' : 'Озвучка выключена';
    voiceBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    voiceBtn.setAttribute('aria-label', label);
    if (voiceLabel) {
      voiceLabel.textContent = label;
    }
  };

  const renderMessages = (items: ChatMessage[]) => {
    messagesEl.innerHTML = '';
    for (const message of items) {
      const item = document.createElement('div');
      const classes = [
        'assistant-message',
        message.role === 'assistant' ? 'assistant-message--bot' : 'assistant-message--user',
      ];
      if (message.isError) classes.push('assistant-message--error');
      item.className = classes.join(' ');
      item.textContent = message.text;
      messagesEl.appendChild(item);
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
    updateChatLayout();
  };

  const renderSuggestions = () => {
    suggestionsEl.innerHTML = '';
    if (!suggestions.length) {
      suggestionsWrap?.classList.add('hidden');
      return;
    }

    suggestionsWrap?.classList.remove('hidden');
    for (const suggestion of suggestions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'assistant-chip';
      button.textContent = suggestion.label;
      button.disabled = busy;
      button.addEventListener('click', () => {
        void handleUserMessage(suggestion.label);
      });
      suggestionsEl.appendChild(button);
    }
  };

  const ensureAvatar = async (): Promise<AssistantAvatar | null> => {
    if (avatar) return avatar;

    if (!avatarPromise) {
      avatarWrap?.setAttribute('data-loading', 'true');
      avatarWrap?.removeAttribute('data-avatar-fallback');
      avatarPromise = import('./avatar')
        .then(({ AssistantAvatar: AvatarClass }) => {
          avatar = new AvatarClass(canvas, audio);
          if (opened) avatar.setRenderSource('panel', true);
          return avatar;
        })
        .catch((error) => {
          console.error('Assistant avatar module failed to load', error);
          avatarPromise = null;
          avatarWrap?.setAttribute('data-avatar-fallback', 'true');
          avatarWrap?.removeAttribute('data-loading');
          avatarWrap?.removeAttribute('data-avatar-ready');
          return null;
        });
    }

    return avatarPromise;
  };

  const clearThinkingTimer = () => {
    if (thinkingTimer !== null) {
      window.clearTimeout(thinkingTimer);
      thinkingTimer = null;
    }
  };

  const speakReply = async (reply: AssistantReply): Promise<void> => {
    const activeAvatar = await ensureAvatar();
    setUiState('thinking');

    if (reply.audioBase64 && reply.lipsync) {
      activeAvatar?.prepareSpeechData(reply.lipsync);
    } else if (reply.audioFile) {
      await activeAvatar?.prepareSpeech(reply.audioFile);
    }

    await new Promise<void>((resolve) => {
      clearThinkingTimer();
      thinkingTimer = window.setTimeout(() => {
        thinkingTimer = null;
        resolve();
      }, THINKING_DELAY_MS);
    });

    setUiState('speaking');
    setSpeakingUi(true);
    const mood = reply.mood ?? 'neutral';

    await new Promise<void>((resolve) => {
      speakEnd = resolve;

      const onEnd = () => {
        if (!speakEnd) return;
        speakEnd = null;
        setSpeakingUi(false);
        activeAvatar?.setState('idle');
        setUiState('idle');
        resolve();
      };

      if (reply.audioBase64) {
        audio.playBase64(reply.audioBase64, {
          onStart: () => activeAvatar?.setState('speaking', mood),
          onEnd,
        });
      } else if (reply.audioFile) {
        audio.play(reply.audioFile, {
          onStart: () => activeAvatar?.setState('speaking', mood),
          onEnd,
        });
      } else {
        onEnd();
        return;
      }

      if (!audio.isEnabled()) {
        onEnd();
      }
    });
  };

  const onPanelResize = () => {
    if (!opened) return;
    syncPanelModal();
  };

  const openPanel = () => {
    if (opened || shellController.isAnimating()) return;
    opened = true;
    if (!assistantOpenTracked) {
      assistantOpenTracked = true;
      reachMetrikaGoal(METRIKA_GOALS.ASSISTANT_OPEN);
    }
    previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    syncPanelModal();
    document.body.classList.add('assistant-open');
    document.addEventListener('keydown', onPanelKeyDown);
    setUiState('idle');
    const avatarLoad = ensureAvatar();
    void shellController.open().then(() => {
      void avatarLoad.then((instance) => {
        instance?.setRenderSource('panel', true);
        instance?.resize();
      });
      window.setTimeout(() => {
        if (!opened) return;
        const focusable = getPanelFocusable();
        (closeBtn && focusable.includes(closeBtn) ? closeBtn : focusable[0] ?? input)?.focus();
      }, 80);
    });
  };

  const closePanel = () => {
    if (!opened || shellController.isAnimating()) return;
    opened = false;
    document.body.classList.remove('assistant-open');
    clearThinkingTimer();
    abortActiveRequest();
    stopSpeaking();
    audio.stop();
    avatar?.setRenderSource('panel', false);
    avatar?.setState('idle');
    setUiState('idle');
    const restoreFocus = previouslyFocused;
    previouslyFocused = null;
    void shellController.close().then(() => {
      document.removeEventListener('keydown', onPanelKeyDown);
      restoreFocus?.focus();
    });
  };

  const handleUserMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    if (speaking) stopSpeaking();

    busy = true;
    chatAbort = new AbortController();
    input.value = '';
    setControlsDisabled(true);
    form.setAttribute('aria-busy', 'true');
    setUiState('thinking');
    updateStopVisibility();

    messages = [...messages, { role: 'user', text: trimmed }];
    renderMessages(messages);
    persistMessages(messages);
    reachMetrikaGoal(METRIKA_GOALS.ASSISTANT_MESSAGE, { length: trimmed.length });

    const historyForApi = buildHistoryForApi(messages.slice(0, -1));

    try {
      const reply = await sendMessage(trimmed, historyForApi, chatAbort.signal);
      messages = [...messages, { role: 'assistant', text: reply.answer }];
      renderMessages(messages);
      persistMessages(messages);
      if (statusPill) {
        statusPill.dataset.state = 'idle';
        statusPill.textContent = STATE_LABELS.idle;
      }

      endBusyState();
      void speakReply(reply);
    } catch (error) {
      if (chatAbort?.signal.aborted || isAbortError(error)) {
        endBusyState();
        return;
      }

      const fallback =
        'Сейчас не удаётся связаться с сервером. Нажмите «Оставить контакт» ниже или позвоните +7 (423) 279-97-59.';
      messages = [...messages, { role: 'assistant', text: fallback, isError: true }];
      renderMessages(messages);
      persistMessages(messages);
      if (statusPill) {
        statusPill.dataset.state = 'idle';
        statusPill.textContent = 'Офлайн';
      }

      endBusyState();
      void speakReply({
        id: 'fallback',
        answer: fallback,
        audioFile: FALLBACK_AUDIO,
        mood: 'thinking',
      });
    } finally {
      input.focus();
    }
  };

  toggle.addEventListener('click', () => {
    if (shellController.isAnimating()) return;
    if (opened) void closePanel();
    else openPanel();
  });

  closeBtn?.addEventListener('click', closePanel);

  stopBtn?.addEventListener('click', () => {
    if (busy) {
      abortActiveRequest();
      input.focus();
      return;
    }
    stopSpeaking();
  });

  const contactCta = root.querySelector<HTMLAnchorElement>('#assistant-contact-cta');
  if (contactCta) {
    contactCta.href = resolveAssistantContactHref();
    contactCta.addEventListener('click', () => {
      const contactForm = document.querySelector<HTMLFormElement>('#contact-form');
      const message = contactForm?.elements.namedItem('message') as HTMLTextAreaElement | null;
      const source = contactForm?.elements.namedItem('source') as HTMLInputElement | null;
      if (message && !message.value.trim()) {
        message.value = messages.filter(item => !item.isError).slice(-6)
          .map(item => `${item.role === 'user' ? 'Клиент' : 'AI'}: ${item.text}`).join('\n').slice(0, 2000);
      }
      if (source) source.value = `${window.location.pathname}#assistant`;
      closePanel();
    });
  }

  voiceBtn?.addEventListener('click', () => {
    audio.setEnabled(!audio.isEnabled());
    updateVoiceButton();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void handleUserMessage(input.value);
  });

  suggestionsEl.addEventListener('wheel', onSuggestionsWheel, { passive: false });
  window.addEventListener('resize', onPanelResize);

  updateVoiceButton();

  void fetchSuggestions()
    .then((payload) => {
      const title = document.getElementById('assistant-title');
      if (title && payload.name) title.textContent = payload.name;
      if (statusPill) {
        statusPill.dataset.state = 'idle';
        statusPill.textContent = STATE_LABELS.idle;
      }

      const persisted = loadPersistedMessages();
      if (persisted?.length) {
        messages = persisted;
        renderMessages(messages);
      } else if (payload.welcome) {
        messages = [{ role: 'assistant', text: payload.welcome }];
        renderMessages(messages);
      }

      suggestions = payload.suggestions;
      renderSuggestions();
    })
    .catch(() => {
      messages = [{ role: 'assistant', text: ASSISTANT.welcomeFallback, isError: true }];
      renderMessages(messages);
      suggestions = [];
      renderSuggestions();
      if (statusPill) {
        statusPill.dataset.state = 'idle';
        statusPill.textContent = 'Офлайн';
      }
    });

  return () => {
    clearThinkingTimer();
    abortActiveRequest();
    stopSpeaking();
    audio.stop();
    document.removeEventListener('keydown', onPanelKeyDown);
    suggestionsEl.removeEventListener('wheel', onSuggestionsWheel);
    window.removeEventListener('resize', onPanelResize);
    avatar?.dispose();
    avatar = null;
    avatarPromise = null;
  };
}
