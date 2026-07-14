import {
  HERO_DIRECTIONS_EVENTS,
  type HeroDirectionsConsultDetail,
} from '@/data/hero-guide';

type HighlightDetail = {
  chip: string;
  active: boolean;
};

export function bootHeroDirections(nav: HTMLElement): () => void {
  const chips = Array.from(nav.querySelectorAll<HTMLAnchorElement>('.direction-chip[data-direction]'));
  if (!chips.length) return () => undefined;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let guideActive = false;
  let beamEl: SVGSVGElement | null = null;
  let previewChip: HTMLAnchorElement | null = null;

  const revealNav = () => {
    nav.classList.add('directions-nav--visible');
  };

  const clearSpotlight = () => {
    chips.forEach((chip) => chip.classList.remove('direction-chip--spotlight'));
  };

  const clearPreview = () => {
    chips.forEach((chip) => chip.classList.remove('direction-chip--preview'));
    previewChip = null;
    document.dispatchEvent(new CustomEvent(HERO_DIRECTIONS_EVENTS.consultClear));
  };

  const previewConsult = (chip: HTMLAnchorElement) => {
    const chipId = chip.dataset.direction;
    const hint = chip.dataset.hint;
    const label = chip.querySelector('.direction-chip__label')?.textContent?.trim();
    if (!chipId || !hint || !label) return;

    chips.forEach((node) => node.classList.remove('direction-chip--preview'));
    chip.classList.add('direction-chip--preview');
    previewChip = chip;

    const detail: HeroDirectionsConsultDetail = {
      chip: chipId,
      label,
      hint,
      href: chip.href,
    };

    document.dispatchEvent(
      new CustomEvent(HERO_DIRECTIONS_EVENTS.consult, { detail }),
    );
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

  const resolveBeamOrigin = (): { x: number; y: number } | null => {
    const heroAnchor = document.querySelector<HTMLElement>('[data-hero-beam-anchor]');
    if (heroAnchor) {
      const rect = heroAnchor.getBoundingClientRect();
      return {
        x: rect.right - 6,
        y: rect.top + rect.height * 0.42,
      };
    }

    const assistantRoot = document.getElementById('assistant-root');
    const toggle = assistantRoot?.querySelector<HTMLElement>('.assistant-toggle');
    if (!toggle) return null;

    const from = toggle.getBoundingClientRect();
    return {
      x: from.left + from.width * 0.15,
      y: from.top + from.height * 0.35,
    };
  };

  const updateBeam = (chip: HTMLElement | null) => {
    if (!chip || prefersReduced || !guideActive) {
      hideBeam();
      return;
    }

    const origin = resolveBeamOrigin();
    if (!origin) {
      hideBeam();
      return;
    }

    if (!beamEl) {
      beamEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      beamEl.setAttribute('class', 'directions-beam');
      beamEl.setAttribute('aria-hidden', 'true');
      beamEl.innerHTML =
        '<defs><linearGradient id="directions-beam-gradient" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="rgba(132,204,22,0.08)"/><stop offset="55%" stop-color="rgba(132,204,22,0.55)"/><stop offset="100%" stop-color="rgba(101,163,13,0.9)"/></linearGradient></defs><line class="directions-beam__line" stroke="url(#directions-beam-gradient)" stroke-width="2" stroke-linecap="round"/></svg>';
      document.body.appendChild(beamEl);
    }

    const to = chip.getBoundingClientRect();
    const x1 = origin.x;
    const y1 = origin.y;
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

  const onHighlight = (event: Event) => {
    const detail = (event as CustomEvent<HighlightDetail>).detail;
    if (!detail) return;

    if (detail.active && detail.chip) {
      guideActive = true;
      clearPreview();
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
    clearPreview();
    nav.classList.add('directions-nav--guided');
  };

  const onGuideEnd = () => {
    guideActive = false;
    nav.classList.remove('directions-nav--guided');
    clearSpotlight();
    hideBeam();
    clearPreview();
  };

  const onChipInteraction = () => {
    if (!nav.classList.contains('directions-nav--guided')) return;
    document.dispatchEvent(new CustomEvent(HERO_DIRECTIONS_EVENTS.guideEnd));
  };

  const onResize = () => {
    const active = chips.find((chip) => chip.classList.contains('direction-chip--spotlight'));
    if (active && guideActive) {
      updateBeam(active);
    }
  };

  const chipFromTarget = (target: EventTarget | null): HTMLAnchorElement | null => {
    if (!(target instanceof Element)) return null;
    return target.closest<HTMLAnchorElement>('.direction-chip[data-direction]');
  };

  const staysInsideNav = (related: EventTarget | null): boolean => {
    return related instanceof Node && nav.contains(related);
  };

  revealNav();

  chips.forEach((chip) => {
    chip.addEventListener('pointerenter', () => {
      onChipInteraction();
      if (!guideActive) previewConsult(chip);
    });
  });

  nav.addEventListener('pointerleave', (event) => {
    if (guideActive) return;
    if (staysInsideNav(event.relatedTarget)) return;
    clearPreview();
  });

  nav.addEventListener('focusin', (event) => {
    const chip = chipFromTarget(event.target);
    if (chip && !guideActive) previewConsult(chip);
  });

  nav.addEventListener('focusout', (event) => {
    if (guideActive) return;
    if (staysInsideNav(event.relatedTarget)) return;
    clearPreview();
  });

  document.addEventListener(HERO_DIRECTIONS_EVENTS.highlight, onHighlight);
  document.addEventListener(HERO_DIRECTIONS_EVENTS.guideStart, onGuideStart);
  document.addEventListener(HERO_DIRECTIONS_EVENTS.guideEnd, onGuideEnd);
  window.addEventListener('resize', onResize, { passive: true });

  return () => {
    clearPreview();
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
