import { SITE } from '@/data/site';

declare global {
  interface Window {
    ym?: (...args: unknown[]) => void;
    __wcbMetrikaLoaded?: boolean;
    __wcbMetrikaPhoneBound?: boolean;
  }
}

export const METRIKA_GOALS = {
  LEAD_FORM: 'lead_form',
  ASSISTANT_OPEN: 'assistant_open',
  ASSISTANT_MESSAGE: 'assistant_message',
  PHONE_CLICK: 'phone_click',
} as const;

export function getMetrikaCounterId(): number | null {
  if (typeof document === 'undefined') return null;
  const fromBanner = document.getElementById('cookie-banner')?.dataset.metrikaId;
  const raw = fromBanner ?? SITE.metrikaId;
  if (!raw || !/^\d+$/.test(String(raw))) return null;
  return Number(raw);
}

export function reachMetrikaGoal(goal: string, params?: Record<string, unknown>): void {
  const counterId = getMetrikaCounterId();
  if (!counterId || typeof window === 'undefined') return;

  const ym = window.ym;
  if (typeof ym !== 'function') return;

  ym(counterId, 'reachGoal', goal, params);
}

function bindPhoneClickGoals(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (window.__wcbMetrikaPhoneBound) return;
  window.__wcbMetrikaPhoneBound = true;

  document.addEventListener(
    'click',
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest('a[href^="tel:"]');
      if (!link) return;
      reachMetrikaGoal(METRIKA_GOALS.PHONE_CLICK, {
        href: link.getAttribute('href') ?? undefined,
      });
    },
    true,
  );
}

/** Метрика грузится из YandexMetrika.astro; здесь — fallback + цели по клику на tel: */
export function initYandexMetrika(metrikaId: string) {
  if (typeof window === 'undefined' || !metrikaId) return;

  const alreadyScript = Array.from(document.scripts).some((script) =>
    script.src.includes('mc.yandex.ru/metrika/tag.js'),
  );

  if (!window.__wcbMetrikaLoaded && !alreadyScript) {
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
  } else {
    window.__wcbMetrikaLoaded = true;
  }

  bindPhoneClickGoals();
}

export const COOKIE_CONSENT_KEY = 'wcb-cookie-consent';

export function getCookieConsent(): 'accepted' | 'declined' | null {
  if (typeof localStorage === 'undefined') return null;
  const value = localStorage.getItem(COOKIE_CONSENT_KEY);
  if (value === 'accepted' || value === 'declined') return value;
  return null;
}
