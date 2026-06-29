import { HERO_GUIDE, HERO_DIRECTIONS_EVENTS } from '@/data/hero-guide';
import type { AssistantAudio } from '@/scripts/assistant/audio';
import type { AssistantAvatar } from '@/scripts/assistant/avatar';

type GuideDeps = {
  root: HTMLElement;
  audio: AssistantAudio;
  ensureAvatar: () => Promise<AssistantAvatar | null>;
  isPanelOpen: () => boolean;
};

export function initHeroDirectionsGuide(deps: GuideDeps): () => void {
  const nav = document.querySelector('[data-hero-directions]');
  if (!nav) return () => undefined;

  const forceReplay = new URLSearchParams(window.location.search).has('replay-guide');
  if (!forceReplay && sessionStorage.getItem(HERO_GUIDE.storageKey) === '1') {
    return () => undefined;
  }

  if (forceReplay) {
    sessionStorage.removeItem(HERO_GUIDE.storageKey);
  }

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bubble = deps.root.querySelector<HTMLElement>('#assistant-hero-hint');
  const toggle = deps.root.querySelector<HTMLElement>('#assistant-toggle');
  const timers: number[] = [];
  let running = false;
  let activeAvatar: AssistantAvatar | null = null;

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

  const hideBubble = () => {
    bubble?.classList.remove('is-visible');
    bubble?.setAttribute('hidden', '');
    deps.root.classList.remove('assistant-root--guiding');
    toggle?.removeAttribute('data-speaking');
  };

  const showBubble = () => {
    if (!bubble) return;
    bubble.removeAttribute('hidden');
    bubble.textContent = HERO_GUIDE.bubbleText;
    bubble.classList.add('is-visible');
    deps.root.classList.add('assistant-root--guiding');
  };

  const finishGuide = (persist = true) => {
    if (!running) return;
    running = false;
    clearTimers();
    hideBubble();
    dispatchHighlight('', false);
    toggle?.removeAttribute('data-speaking');
    deps.audio.stop();
    activeAvatar?.setRenderSource('guide', false);
    activeAvatar?.setState('idle');
    if (persist) {
      sessionStorage.setItem(HERO_GUIDE.storageKey, '1');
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
    showBubble();
    toggle?.setAttribute('data-speaking', 'true');

    activeAvatar = await deps.ensureAvatar();
    activeAvatar?.setRenderSource('guide', true);

    if (!prefersReduced && deps.audio.isEnabled()) {
      await activeAvatar?.prepareSpeech(HERO_GUIDE.audioFile);
      deps.audio.play(HERO_GUIDE.audioFile, {
        onStart: () => activeAvatar?.setState('speaking', 'neutral'),
        onEnd: () => {
          activeAvatar?.setState('idle');
          toggle?.removeAttribute('data-speaking');
        },
      });
    }

    for (const step of HERO_GUIDE.highlights) {
      schedule(() => dispatchHighlight(step.chip, true), step.atMs);
      schedule(() => dispatchHighlight(step.chip, false), step.atMs + step.durationMs);
    }

    const totalMs = Math.max(
      ...HERO_GUIDE.highlights.map((step) => step.atMs + step.durationMs),
      9000,
    );

    schedule(() => finishGuide(), totalMs + 600);
  };

  const cancelOnInteraction = () => {
    finishGuide();
  };

  schedule(() => {
    void runGuide();
  }, HERO_GUIDE.startDelayMs);

  toggle?.addEventListener('click', cancelOnInteraction, { once: true });
  nav.addEventListener('click', cancelOnInteraction, { once: true });
  document.addEventListener(HERO_DIRECTIONS_EVENTS.guideEnd, onExternalGuideEnd);

  return () => {
    document.removeEventListener(HERO_DIRECTIONS_EVENTS.guideEnd, onExternalGuideEnd);
    finishGuide(false);
    clearTimers();
  };
}
