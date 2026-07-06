import { fetchSuggestions, sendMessage, type AssistantReply, type AssistantSuggestion } from '@/scripts/assistant/api';
import { AssistantAudio } from '@/scripts/assistant/audio';
import type { AssistantAvatar } from '@/scripts/assistant/avatar';
import { initAssistantShell } from '@/scripts/assistant/shell-animation';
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

function resolveAssistantContactHref(): string {
  if (document.getElementById('contact')) return '#contact';
  if (document.getElementById('lead')) return '#lead';
  return '/#contact';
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
  let speakEnd: (() => void) | null = null;
  let opened = false;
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

  const setSpeakingUi = (active: boolean) => {
    speaking = active;
    if (!stopBtn) return;
    stopBtn.classList.toggle('hidden', !active);
    stopBtn.hidden = !active;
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
    input.value = '';
    setControlsDisabled(true);
    form.setAttribute('aria-busy', 'true');
    setUiState('thinking');

    messages = [...messages, { role: 'user', text: trimmed }];
    renderMessages(messages);

    try {
      const reply = await sendMessage(trimmed);
      messages = [...messages, { role: 'assistant', text: reply.answer }];
      renderMessages(messages);
      if (statusPill) {
        statusPill.dataset.state = 'idle';
        statusPill.textContent = STATE_LABELS.idle;
      }

      busy = false;
      form.removeAttribute('aria-busy');
      setControlsDisabled(false);
      renderSuggestions();
      void speakReply(reply);
    } catch {
      const fallback =
        'Сейчас не удаётся связаться с сервером. Нажмите «Оставить контакт» ниже или позвоните +7 (423) 279-97-59.';
      messages = [...messages, { role: 'assistant', text: fallback, isError: true }];
      renderMessages(messages);
      if (statusPill) {
        statusPill.dataset.state = 'idle';
        statusPill.textContent = 'Офлайн';
      }

      busy = false;
      form.removeAttribute('aria-busy');
      setControlsDisabled(false);
      renderSuggestions();
      void speakReply({
        id: 'fallback',
        answer: fallback,
        audioFile: FALLBACK_AUDIO,
        mood: 'thinking',
      });
    } finally {
      if (busy) {
        busy = false;
        form.removeAttribute('aria-busy');
        setControlsDisabled(false);
        renderSuggestions();
      }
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
    stopSpeaking();
  });

  const contactCta = root.querySelector<HTMLAnchorElement>('#assistant-contact-cta');
  if (contactCta) {
    contactCta.href = resolveAssistantContactHref();
    contactCta.addEventListener('click', () => {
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
      if (statusPill) {
        statusPill.dataset.state = 'idle';
        statusPill.textContent = STATE_LABELS.idle;
      }
      if (payload.welcome) {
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
