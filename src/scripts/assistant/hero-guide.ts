import { HERO_GUIDE, HERO_DIRECTIONS_EVENTS } from '@/data/hero-guide';
import type { AssistantAudio } from '@/scripts/assistant/audio';
import type { AssistantAvatar } from '@/scripts/assistant/avatar';

type GuideDeps = {
  root: HTMLElement;
  audio: AssistantAudio;
  isPanelOpen: () => boolean;
  ensureAvatar?: () => Promise<AssistantAvatar | null>;
};

function safeSessionGet(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* private mode / storage quota */
  }
}

function safeSessionRemove(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* private mode */
  }
}

export function initHeroDirectionsGuide(deps: GuideDeps): () => void {
  const nav = document.querySelector('[data-hero-directions]');
  if (!nav) return () => undefined;

  const forceReplay = new URLSearchParams(window.location.search).has('replay-guide');
  const guideAlreadySeen = !forceReplay && safeSessionGet(HERO_GUIDE.storageKey) === '1';

  if (forceReplay) {
    safeSessionRemove(HERO_GUIDE.storageKey);
  }

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const bubble = deps.root.querySelector<HTMLElement>('#hero-guide-bubble');
  const cta = deps.root.querySelector<HTMLAnchorElement>('#hero-guide-cta');
  const ctaNote = deps.root.querySelector<HTMLElement>('#hero-guide-cta-note');
  const avatarWrap = deps.root.querySelector<HTMLElement>('#hero-guide-avatar-wrap');
  const timers: number[] = [];
  let running = false;
  let ctaVisible = false;

  const schedule = (fn: () => void, delayMs: number) => {
    timers.push(window.setTimeout(fn, delayMs));
  };

  const clearTimers = () => {
    timers.forEach((id) => window.clearTimeout(id));
    timers.length = 0;
  };

  const dispatchHighlight = (chip: string, active: boolean) => {
    document.dispatchEvent(
      new CustomEvent(HERO_DIRECTIONS_EVENTS.highlight, {
        detail: { chip, active },
      }),
    );
  };

  const setBubbleText = (text: string) => {
    if (!bubble) return;
    bubble.textContent = text;
  };

  const showBubble = (text: string) => {
    if (!bubble) return;
    setBubbleText(text);
    bubble.classList.add('is-visible');
  };

  const hideLeadCta = () => {
    ctaVisible = false;
    cta?.classList.remove('is-visible');
    cta?.setAttribute('hidden', '');
    ctaNote?.classList.remove('is-visible');
    ctaNote?.setAttribute('hidden', '');
  };

  const showLeadCta = () => {
    if (ctaVisible || !cta) return;
    ctaVisible = true;
    cta.href = HERO_GUIDE.leadCta.href;
    cta.textContent = HERO_GUIDE.leadCta.label;
    cta.removeAttribute('hidden');
    cta.classList.add('is-visible');
    if (ctaNote) {
      ctaNote.textContent = HERO_GUIDE.leadCta.note;
      ctaNote.removeAttribute('hidden');
      ctaNote.classList.add('is-visible');
    }
  };

  const setGuidingUi = (active: boolean) => {
    deps.root.classList.toggle('hero-guide-block--guiding', active);
    avatarWrap?.toggleAttribute('data-speaking', active);
  };

  const hideGuideUi = () => {
    hideLeadCta();
    setGuidingUi(false);
    avatarWrap?.removeAttribute('data-speaking');
    showBubble(HERO_GUIDE.idleLine);
    document.dispatchEvent(new CustomEvent(HERO_DIRECTIONS_EVENTS.consultClear));
  };

  const finishGuide = (persist = true) => {
    if (!running) return;
    running = false;
    clearTimers();
    hideGuideUi();
    dispatchHighlight('', false);
    deps.audio.stop();
    void deps.ensureAvatar?.().then((avatar) => avatar?.setState('idle'));
    if (persist) {
      safeSessionSet(HERO_GUIDE.storageKey, '1');
    }
    document.dispatchEvent(new CustomEvent(HERO_DIRECTIONS_EVENTS.guideEnd));
  };

  const onExternalGuideEnd = () => {
    finishGuide();
  };

  const runGuide = async () => {
    if (running || deps.isPanelOpen()) return;
    running = true;

    document.dispatchEvent(new CustomEvent(HERO_DIRECTIONS_EVENTS.guideStart));
    setGuidingUi(true);
    showBubble(HERO_GUIDE.introLine);

    const avatar = (await deps.ensureAvatar?.()) ?? null;
    const allowAudio = !prefersReduced && !coarsePointer && deps.audio.isEnabled();

    if (allowAudio && avatar) {
      try {
        await avatar.prepareSpeech(HERO_GUIDE.audioFile);
        deps.audio.play(HERO_GUIDE.audioFile, {
          onStart: () => avatar.setState('speaking', 'happy'),
          onEnd: () => avatar.setState('idle'),
        });
      } catch {
        avatar.setState('idle');
      }
    }

    for (const step of HERO_GUIDE.highlights) {
      schedule(() => {
        dispatchHighlight(step.chip, true);
        showBubble(step.line);
        avatar?.setState('speaking', 'happy');
      }, step.atMs);
      schedule(() => {
        dispatchHighlight(step.chip, false);
        avatar?.setState('idle');
      }, step.atMs + step.durationMs);
    }

    schedule(() => showLeadCta(), HERO_GUIDE.leadCta.showAtMs);

    const totalMs = Math.max(
      ...HERO_GUIDE.highlights.map((step) => step.atMs + step.durationMs),
      HERO_GUIDE.leadCta.showAtMs + 3200,
      9000,
    );

    schedule(() => finishGuide(), totalMs + 600);
  };

  const cancelOnInteraction = () => {
    finishGuide();
  };

  const shouldAutoStart = forceReplay || (!guideAlreadySeen && HERO_GUIDE.autoStartOnFirstVisit);

  if (shouldAutoStart) {
    schedule(() => {
      void runGuide();
    }, HERO_GUIDE.startDelayMs);

    cta?.addEventListener('click', cancelOnInteraction, { once: true });
    nav.addEventListener('click', cancelOnInteraction, { once: true });

    const assistantToggle = document.querySelector('#assistant-toggle');
    assistantToggle?.addEventListener('click', cancelOnInteraction, { once: true });
  }

  document.addEventListener(HERO_DIRECTIONS_EVENTS.guideEnd, onExternalGuideEnd);

  showBubble(HERO_GUIDE.idleLine);

  return () => {
    document.removeEventListener(HERO_DIRECTIONS_EVENTS.guideEnd, onExternalGuideEnd);
    finishGuide(false);
    clearTimers();
  };
}
