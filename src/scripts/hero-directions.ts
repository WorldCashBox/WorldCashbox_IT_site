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
  let selectedChip: HTMLAnchorElement | null = null;

  const revealNav = () => {
    nav.classList.add('directions-nav--visible');
  };

  const clearSpotlight = () => {
    chips.forEach((chip) => chip.classList.remove('direction-chip--spotlight'));
  };

  const setChipSelected = (chip: HTMLAnchorElement | null, selected: boolean) => {
    if (!chip) return;
    chip.classList.toggle('direction-chip--selected', selected);
    if (selected) {
      chip.setAttribute('aria-current', 'true');
    } else {
      chip.removeAttribute('aria-current');
    }
  };

  const clearSelected = () => {
    setChipSelected(selectedChip, false);
    selectedChip = null;
    document.dispatchEvent(new CustomEvent(HERO_DIRECTIONS_EVENTS.consultClear));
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
        '<defs><linearGradient id="directions-beam-gradient" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="rgba(41,182,246,0.05)"/><stop offset="55%" stop-color="rgba(79,195,247,0.55)"/><stop offset="100%" stop-color="rgba(41,182,246,0.9)"/></linearGradient></defs><line class="directions-beam__line" stroke="url(#directions-beam-gradient)" stroke-width="2" stroke-linecap="round"/></svg>';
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

  const consultChip = (chip: HTMLAnchorElement) => {
    const chipId = chip.dataset.direction;
    const hint = chip.dataset.hint;
    const label = chip.querySelector('.direction-chip__label')?.textContent?.trim();
    if (!chipId || !hint || !label) return;

    if (selectedChip && selectedChip !== chip) {
      setChipSelected(selectedChip, false);
    }

    selectedChip = chip;
    setChipSelected(chip, true);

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

  const onHighlight = (event: Event) => {
    const detail = (event as CustomEvent<HighlightDetail>).detail;
    if (!detail) return;

    if (detail.active && detail.chip) {
      guideActive = true;
      clearSelected();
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
    clearSelected();
    nav.classList.add('directions-nav--guided');
  };

  const onGuideEnd = () => {
    guideActive = false;
    nav.classList.remove('directions-nav--guided');
    clearSpotlight();
    hideBeam();
    clearSelected();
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

  const onDocumentClick = (event: MouseEvent) => {
    if (!selectedChip) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (selectedChip.contains(target)) return;
    if (target instanceof Element && target.closest('#hero-guide-chip-link')) return;
    clearSelected();
  };

  const onDocumentKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !selectedChip) return;
    event.preventDefault();
    const chip = selectedChip;
    clearSelected();
    chip.focus();
  };

  revealNav();

  chips.forEach((chip) => {
    chip.addEventListener('pointerenter', onChipInteraction, { once: true });
    chip.addEventListener('focus', onChipInteraction, { once: true });

    chip.addEventListener('click', (event) => {
      if (guideActive) return;

      if (selectedChip === chip) {
        setChipSelected(chip, false);
        selectedChip = null;
        return;
      }

      event.preventDefault();
      consultChip(chip);
    });
  });

  document.addEventListener('click', onDocumentClick);
  document.addEventListener('keydown', onDocumentKeyDown);
  document.addEventListener(HERO_DIRECTIONS_EVENTS.highlight, onHighlight);
  document.addEventListener(HERO_DIRECTIONS_EVENTS.guideStart, onGuideStart);
  document.addEventListener(HERO_DIRECTIONS_EVENTS.guideEnd, onGuideEnd);
  window.addEventListener('resize', onResize, { passive: true });

  return () => {
    clearSelected();
    clearSpotlight();
    hideBeam();
    beamEl?.remove();
    beamEl = null;
    document.removeEventListener('click', onDocumentClick);
    document.removeEventListener('keydown', onDocumentKeyDown);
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
