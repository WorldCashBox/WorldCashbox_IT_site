import { SITE } from '@/data/site';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    __wcbGaLoaded?: boolean;
  }
}

export function getGaMeasurementId(): string | null {
  if (typeof document === 'undefined') return null;
  const fromBanner = document.getElementById('cookie-banner')?.dataset.gaId;
  const raw = fromBanner ?? SITE.gaMeasurementId;
  if (!raw || !/^G-[A-Z0-9]+$/i.test(String(raw))) return null;
  return String(raw);
}

export function initGoogleAnalytics(measurementId: string): void {
  if (typeof window === 'undefined' || !measurementId) return;
  if (window.__wcbGaLoaded) return;
  window.__wcbGaLoaded = true;

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  }
  window.gtag = gtag;
  gtag('js', new Date());
  gtag('config', measurementId);
}

export function initGaIfConsented(measurementId: string): void {
  const consent = localStorage.getItem('wcb-cookie-consent');
  if (consent === 'accepted') {
    initGoogleAnalytics(measurementId);
  }
}
