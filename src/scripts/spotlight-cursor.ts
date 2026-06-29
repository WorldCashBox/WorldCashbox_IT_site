const INTERACTIVE =
  'a, button, input, textarea, select, label, summary, [role="button"], .direction-chip, .proof-stats__link, .card-surface';

function canUseEffects() {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (window.matchMedia('(pointer: coarse)').matches) return false;
  return true;
}

export function bootSpotlightCursor() {
  if (!canUseEffects()) return () => {};

  const cursor = document.querySelector<HTMLElement>('[data-custom-cursor]');
  const pageMesh = document.querySelector<HTMLElement>('[data-page-mesh]');
  if (!cursor || !pageMesh) return () => {};

  document.body.classList.add('has-custom-cursor');

  let hoverTarget = false;

  const moveCursor = (x: number, y: number) => {
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };

  const updateSpotlight = (x: number, y: number) => {
    const width = window.innerWidth || 1;
    const height = window.innerHeight || 1;

    pageMesh.style.setProperty('--spot-x', `${(x / width) * 100}%`);
    pageMesh.style.setProperty('--spot-y', `${(y / height) * 100}%`);
    pageMesh.style.setProperty('--spot-opacity', '1');
  };

  const onMove = (e: MouseEvent) => {
    cursor.classList.add('is-ready');
    moveCursor(e.clientX, e.clientY);
    updateSpotlight(e.clientX, e.clientY);

    const interactive = Boolean((e.target as Element | null)?.closest(INTERACTIVE));
    if (interactive !== hoverTarget) {
      hoverTarget = interactive;
      cursor.classList.toggle('is-hover', interactive);
    }
  };

  const onLeave = () => {
    cursor.classList.remove('is-ready', 'is-hover', 'is-pressed');
    pageMesh.style.setProperty('--spot-opacity', '0');
  };

  const onDown = () => cursor.classList.add('is-pressed');
  const onUp = () => cursor.classList.remove('is-pressed');

  window.addEventListener('mousemove', onMove, { passive: true });
  document.documentElement.addEventListener('mouseleave', onLeave);
  window.addEventListener('mousedown', onDown, { passive: true });
  window.addEventListener('mouseup', onUp, { passive: true });

  return () => {
    document.body.classList.remove('has-custom-cursor');
    window.removeEventListener('mousemove', onMove);
    document.documentElement.removeEventListener('mouseleave', onLeave);
    window.removeEventListener('mousedown', onDown);
    window.removeEventListener('mouseup', onUp);
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => bootSpotlightCursor(), { once: true });
} else {
  bootSpotlightCursor();
}
