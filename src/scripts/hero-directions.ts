import { HERO_DIRECTIONS_EVENTS } from '@/data/hero-guide';

const PULSE_INTERVAL_MS = 3400;
const PULSE_INITIAL_DELAY_MS = 4200;

type HighlightDetail = {
  chip: string;
  active: boolean;
};

export function bootHeroDirections(nav: HTMLElement): () => void {
  const chips = Array.from(nav.querySelectorAll<HTMLAnchorElement>('.direction-chip'));
  if (!chips.length) return () => undefined;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let guideActive = false;
  let pulseTimer: number | null = null;
  let pulseIndex = 0;
  let beamEl: SVGSVGElement | null = null;

  const revealNav = () => {
    nav.classList.add('directions-nav--visible');
  };

  const clearSpotlight = () => {
    chips.forEach((chip) => chip.classList.remove('direction-chip--spotlight'));
  };

  const setSpotlight = (chipId: string | null) => {
    clearSpotlight();
    if (!chipId) return;
    const chip = chips.find((node) => node.dataset.direction === chipId);
    chip?.classList.add('direction-chip--spotlight');
    return chip ?? null;
  };

  const hideBeam = () => {
    beamEl?.classList.remove('is-visible');
  };

  const updateBeam = (chip: HTMLElement | null) => {
    if (!chip || prefersReduced) {
      hideBeam();
      return;
    }

    const assistantRoot = document.getElementById('assistant-root');
    const toggle = assistantRoot?.querySelector<HTMLElement>('.assistant-toggle');
    if (!toggle) {
      hideBeam();
      return;
    }

    if (!beamEl) {
      beamEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      beamEl.setAttribute('class', 'directions-beam');
      beamEl.setAttribute('aria-hidden', 'true');
      beamEl.innerHTML =
        '<defs><linearGradient id="directions-beam-gradient" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="rgba(41,182,246,0.05)"/><stop offset="55%" stop-color="rgba(79,195,247,0.55)"/><stop offset="100%" stop-color="rgba(41,182,246,0.9)"/></linearGradient></defs><line class="directions-beam__line" stroke="url(#directions-beam-gradient)" stroke-width="2" stroke-linecap="round"/></svg>';
      document.body.appendChild(beamEl);
    }

    const from = toggle.getBoundingClientRect();
    const to = chip.getBoundingClientRect();
    const x1 = from.left + from.width * 0.15;
    const y1 = from.top + from.height * 0.35;
    const x2 = to.left + to.width / 2;
    const y2 = to.top + to.height / 2;

    beamEl.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
    beamEl.style.width = `${window.innerWidth}px`;
    beamEl.style.height = `${window.innerHeight}px`;

    const line = beamEl.querySelector('line');
    if (line) {
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
    }

    beamEl.classList.add('is-visible');
  };

  const stopIdlePulse = () => {
    if (pulseTimer !== null) {
      window.clearInterval(pulseTimer);
      pulseTimer = null;
    }
    nav.classList.remove('directions-nav--idle-pulse');
    clearSpotlight();
  };

  const runIdlePulse = () => {
    if (prefersReduced || guideActive || pulseTimer !== null) return;

    nav.classList.add('directions-nav--idle-pulse');
    const tick = () => {
      if (guideActive) return;
      const chip = chips[pulseIndex % chips.length];
      clearSpotlight();
      chip.classList.add('direction-chip--spotlight');
      pulseIndex += 1;
    };

    tick();
    pulseTimer = window.setInterval(tick, PULSE_INTERVAL_MS);
  };

  const onHighlight = (event: Event) => {
    const detail = (event as CustomEvent<HighlightDetail>).detail;
    if (!detail) return;

    if (detail.active && detail.chip) {
      guideActive = true;
      stopIdlePulse();
      const chip = setSpotlight(detail.chip);
      updateBeam(chip ?? null);
      nav.classList.add('directions-nav--guided');
      return;
    }

    if (detail.chip) {
      chips
        .find((node) => node.dataset.direction === detail.chip)
        ?.classList.remove('direction-chip--spotlight');
    } else {
      clearSpotlight();
    }

    if (!chips.some((chip) => chip.classList.contains('direction-chip--spotlight'))) {
      hideBeam();
    }
  };

  const onGuideStart = () => {
    guideActive = true;
    stopIdlePulse();
    nav.classList.add('directions-nav--guided');
  };

  const onGuideEnd = () => {
    guideActive = false;
    nav.classList.remove('directions-nav--guided');
    clearSpotlight();
    hideBeam();
    if (!prefersReduced) {
      window.setTimeout(runIdlePulse, 1200);
    }
  };

  const onChipInteraction = () => {
    if (!nav.classList.contains('directions-nav--guided')) return;
    document.dispatchEvent(new CustomEvent(HERO_DIRECTIONS_EVENTS.guideEnd));
  };

  const onResize = () => {
    const active = chips.find((chip) => chip.classList.contains('direction-chip--spotlight'));
    if (active && nav.classList.contains('directions-nav--guided')) {
      updateBeam(active);
    }
  };

  revealNav();

  chips.forEach((chip) => {
    chip.addEventListener('pointerenter', onChipInteraction, { once: true });
    chip.addEventListener('focus', onChipInteraction, { once: true });
  });

  document.addEventListener(HERO_DIRECTIONS_EVENTS.highlight, onHighlight);
  document.addEventListener(HERO_DIRECTIONS_EVENTS.guideStart, onGuideStart);
  document.addEventListener(HERO_DIRECTIONS_EVENTS.guideEnd, onGuideEnd);
  window.addEventListener('resize', onResize, { passive: true });

  if (!prefersReduced) {
    window.setTimeout(runIdlePulse, PULSE_INITIAL_DELAY_MS);
  }

  return () => {
    stopIdlePulse();
    clearSpotlight();
    hideBeam();
    beamEl?.remove();
    beamEl = null;
    document.removeEventListener(HERO_DIRECTIONS_EVENTS.highlight, onHighlight);
    document.removeEventListener(HERO_DIRECTIONS_EVENTS.guideStart, onGuideStart);
    document.removeEventListener(HERO_DIRECTIONS_EVENTS.guideEnd, onGuideEnd);
    window.removeEventListener('resize', onResize);
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHeroDirectionsFromDom, { once: true });
} else {
  initHeroDirectionsFromDom();
}

function initHeroDirectionsFromDom(): void {
  const nav = document.querySelector<HTMLElement>('[data-hero-directions]');
  if (!nav) return;
  bootHeroDirections(nav);
}
