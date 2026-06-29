import {
  COOKIE_CONSENT_KEY,
  getCookieConsent,
  initAnalyticsIfConsented,
  initYandexMetrika,
} from '@/scripts/metrika.ts';

const COOKIE_OFFSET_VAR = '--cookie-banner-offset';
const COOKIE_OFFSET_GAP_PX = 12;

function syncCookieBannerOffset(banner: HTMLElement) {
  if (banner.classList.contains('hidden')) {
    document.documentElement.style.removeProperty(COOKIE_OFFSET_VAR);
    return;
  }

  const height = banner.getBoundingClientRect().height;
  document.documentElement.style.setProperty(COOKIE_OFFSET_VAR, `${height + COOKIE_OFFSET_GAP_PX}px`);
}

export function initCookieBanner(metrikaId: string) {
  const banner = document.getElementById('cookie-banner');
  const accept = document.getElementById('cookie-accept');
  const decline = document.getElementById('cookie-decline');
  if (!banner) return;

  let previouslyFocused: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;

  const focusableSelector = 'button:not([disabled]), a[href]';

  const getFocusable = () =>
    Array.from(banner.querySelectorAll<HTMLElement>(focusableSelector)).filter(
      (el) => el.getAttribute('aria-hidden') !== 'true',
    );

  const setBannerVisible = (visible: boolean) => {
    banner.classList.toggle('hidden', !visible);
    banner.setAttribute('aria-hidden', visible ? 'false' : 'true');
    if (visible) {
      banner.removeAttribute('inert');
      syncCookieBannerOffset(banner);
      if ('ResizeObserver' in window) {
        resizeObserver?.disconnect();
        resizeObserver = new ResizeObserver(() => syncCookieBannerOffset(banner));
        resizeObserver.observe(banner);
      }
    } else {
      banner.setAttribute('inert', '');
      resizeObserver?.disconnect();
      resizeObserver = null;
      syncCookieBannerOffset(banner);
    }
  };

  const dismissListeners = () => {
    document.removeEventListener('keydown', onKeyDown);
  };

  const hideBanner = (restoreFocus = true) => {
    setBannerVisible(false);
    dismissListeners();
    if (restoreFocus) {
      const restore = previouslyFocused;
      previouslyFocused = null;
      restore?.focus();
    }
  };

  const saveDeclined = () => {
    localStorage.setItem(COOKIE_CONSENT_KEY, 'declined');
    hideBanner();
  };

  const saveAccepted = () => {
    localStorage.setItem(COOKIE_CONSENT_KEY, 'accepted');
    hideBanner();
    initYandexMetrika(metrikaId);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (banner.classList.contains('hidden')) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      saveDeclined();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = getFocusable();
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

  const consent = getCookieConsent();

  if (!consent) {
    previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setBannerVisible(true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', () => syncCookieBannerOffset(banner), { passive: true });

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => {
      if (banner.classList.contains('hidden')) return;
      syncCookieBannerOffset(banner);
      accept?.focus();
    }, prefersReduced ? 0 : 120);
  } else {
    initAnalyticsIfConsented(metrikaId);
  }

  accept?.addEventListener('click', saveAccepted);
  decline?.addEventListener('click', saveDeclined);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    const metrikaId = document.getElementById('cookie-banner')?.dataset.metrikaId;
    if (metrikaId) initCookieBanner(metrikaId);
  }, { once: true });
} else {
  const metrikaId = document.getElementById('cookie-banner')?.dataset.metrikaId;
  if (metrikaId) initCookieBanner(metrikaId);
}
