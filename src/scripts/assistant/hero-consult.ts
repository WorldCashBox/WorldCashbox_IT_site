import {
  HERO_GUIDE,
  HERO_DIRECTIONS_EVENTS,
  heroGuideChipLinkLabel,
  type HeroDirectionsConsultDetail,
} from '@/data/hero-guide';

export function initHeroDirectionsConsult(root: HTMLElement): () => void {
  const bubble = root.querySelector<HTMLElement>('#hero-guide-bubble');
  const chipLink = root.querySelector<HTMLAnchorElement>('#hero-guide-chip-link');
  const avatarWrap = root.querySelector<HTMLElement>('#hero-guide-avatar-wrap');

  const hideChipLink = () => {
    if (!chipLink) return;
    chipLink.setAttribute('hidden', '');
    chipLink.removeAttribute('href');
    chipLink.setAttribute('tabindex', '-1');
    chipLink.removeAttribute('aria-label');
  };

  const showIdle = () => {
    if (!bubble) return;
    bubble.textContent = HERO_GUIDE.idleLine;
    bubble.classList.add('is-visible');
    hideChipLink();
    avatarWrap?.removeAttribute('data-speaking');
  };

  const onConsult = (event: Event) => {
    const detail = (event as CustomEvent<HeroDirectionsConsultDetail>).detail;
    if (!detail || !bubble) return;

    bubble.textContent = `${detail.label} — ${detail.hint}`;
    bubble.classList.add('is-visible');
    avatarWrap?.setAttribute('data-speaking', 'true');

    if (chipLink) {
      chipLink.href = detail.href;
      chipLink.textContent = heroGuideChipLinkLabel(detail.label);
      chipLink.setAttribute(
        'aria-label',
        `${detail.label}. ${HERO_GUIDE.navHint}`,
      );
      chipLink.removeAttribute('hidden');
      chipLink.removeAttribute('tabindex');
    }
  };

  const onConsultClear = () => {
    showIdle();
  };

  document.addEventListener(HERO_DIRECTIONS_EVENTS.consult, onConsult);
  document.addEventListener(HERO_DIRECTIONS_EVENTS.consultClear, onConsultClear);

  hideChipLink();
  showIdle();

  return () => {
    document.removeEventListener(HERO_DIRECTIONS_EVENTS.consult, onConsult);
    document.removeEventListener(HERO_DIRECTIONS_EVENTS.consultClear, onConsultClear);
  };
}
