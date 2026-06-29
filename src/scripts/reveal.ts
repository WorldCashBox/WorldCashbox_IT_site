export function initReveal() {
  if (typeof window === 'undefined') return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  initTimelineTracks(prefersReduced);
  syncOffscreenAccessibleNames();

  const items = document.querySelectorAll<HTMLElement>('[data-reveal]');

  if (!items.length) return;

  if (prefersReduced || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  try {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );

    items.forEach((el, index) => {
      if (!el.style.getPropertyValue('--reveal-delay')) {
        el.style.setProperty('--reveal-delay', `${Math.min(index % 6, 5) * 100}ms`);
      }
      observer.observe(el);
    });
  } catch {
    items.forEach((el) => el.classList.add('is-visible'));
  }
}

/** Chrome returns empty innerText for below-fold nodes; mirror textContent for audit + AT. */
function syncOffscreenAccessibleNames() {
  const normalize = (value: string | undefined) => value?.replace(/\s+/g, ' ').trim() ?? '';

  document.querySelectorAll<HTMLElement>('a, h1, h2, h3, h4, h5, h6').forEach((el) => {
    if (el.getAttribute('aria-label')?.trim()) return;
    const text = normalize(el.textContent);
    if (!text || normalize(el.innerText)) return;
    el.setAttribute('aria-label', text);
  });

  document.querySelectorAll<HTMLLabelElement>('label[for]').forEach((label) => {
    const text = normalize(label.textContent);
    if (!text || normalize(label.innerText)) return;
    const control = document.getElementById(label.htmlFor);
    if (!control || control.getAttribute('aria-label')?.trim()) return;
    control.setAttribute('aria-label', text);
  });
}

function initTimelineTracks(prefersReduced: boolean) {
  const tracks = document.querySelectorAll<HTMLElement>('[data-timeline]');
  if (!tracks.length) return;

  if (prefersReduced || !('IntersectionObserver' in window)) {
    tracks.forEach((track) => track.classList.add('is-animated'));
    return;
  }

  try {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-animated');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.18, rootMargin: '0px 0px -32px 0px' },
    );

    tracks.forEach((track) => observer.observe(track));
  } catch {
    tracks.forEach((track) => track.classList.add('is-animated'));
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initReveal, { once: true });
} else {
  initReveal();
}
