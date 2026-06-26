declare global {
  interface Window {
    ym?: (...args: unknown[]) => void;
    __wcbMetrikaLoaded?: boolean;
  }
}

export function initYandexMetrika(metrikaId: string) {
  if (typeof window === 'undefined' || !metrikaId) return;
  if (window.__wcbMetrikaLoaded) return;

  window.__wcbMetrikaLoaded = true;

  (function (m, e, t, r, i, k, a) {
    const w = m as Window & { [key: string]: unknown };
    w[i] =
      w[i] ||
      function (...args: unknown[]) {
        const fn = w[i] as { a?: unknown[] };
        fn.a = fn.a || [];
        fn.a.push(args);
      };
    (w[i] as { l?: number }).l = Date.now();
    for (let j = 0; j < document.scripts.length; j++) {
      if (document.scripts[j].src === r) return;
    }
    k = e.createElement(t);
    a = e.getElementsByTagName(t)[0];
    (k as HTMLScriptElement).async = true;
    (k as HTMLScriptElement).src = r;
    a.parentNode?.insertBefore(k, a);
  })(window, document, 'script', `https://mc.yandex.ru/metrika/tag.js?id=${metrikaId}`, 'ym');

  window.ym?.(Number(metrikaId), 'init', {
    ssr: true,
    webvisor: true,
    clickmap: true,
    ecommerce: 'dataLayer',
    referrer: document.referrer,
    url: location.href,
    accurateTrackBounce: true,
    trackLinks: true,
  });
}

export const COOKIE_CONSENT_KEY = 'wcb-cookie-consent';

export function getCookieConsent(): 'accepted' | 'declined' | null {
  if (typeof localStorage === 'undefined') return null;
  const value = localStorage.getItem(COOKIE_CONSENT_KEY);
  if (value === 'accepted' || value === 'declined') return value;
  return null;
}

export function initAnalyticsIfConsented(metrikaId: string) {
  if (getCookieConsent() === 'accepted') {
    initYandexMetrika(metrikaId);
  }
}
