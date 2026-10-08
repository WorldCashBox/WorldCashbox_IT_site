import {
  COOKIE_CONSENT_KEY,
  getCookieConsent,
  initYandexMetrika,
} from '@/scripts/metrika.ts';
import { initGaIfConsented, initGoogleAnalytics } from '@/scripts/ga4.ts';

const PAGE_INERT_SELECTOR =
  '.site-header, #main-content, .site-footer, #sticky-cta-bar, #assistant-root, #cookie-banner, #cookie-settings-fab';

const SETTINGS_FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), summary';

function persistConsent(accepted: boolean): boolean {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, accepted ? 'accepted' : 'declined');
    return true;
  } catch {
    return false;
  }
}

export function initCookieBanner(metrikaId: string, gaMeasurementId?: string) {
  const banner = document.getElementById('cookie-banner');
  const fab = document.getElementById('cookie-settings-fab');
  const settings = document.getElementById('cookie-settings');
  const settingsPanel = settings?.querySelector<HTMLElement>('.cookie-settings__panel');
  const accept = document.getElementById('cookie-accept');
  const decline = document.getElementById('cookie-decline');
  const openSettings = document.getElementById('cookie-open-settings');
  const settingsClose = document.getElementById('cookie-settings-close');
  const settingsBackdrop = document.getElementById('cookie-settings-backdrop');
  const confirmSettings = document.getElementById('cookie-confirm-settings');
  const declineSettings = document.getElementById('cookie-decline-settings');
  const acceptAllSettings = document.getElementById('cookie-accept-all-settings');
  const enableAll = document.getElementById('cookie-enable-all');
  const analyticsToggle = document.getElementById('cookie-analytics-ga') as HTMLInputElement | null;

  if (!banner || !settings || !fab || !settingsPanel) return;

  // Метрика всегда — для Директа/Вебмастера; баннер управляет только GA4.
  if (metrikaId) initYandexMetrika(metrikaId);

  let settingsOpenedFromBanner = false;
  let previouslyFocused: HTMLElement | null = null;

  const getSettingsFocusable = () =>
    Array.from(settingsPanel.querySelectorAll<HTMLElement>(SETTINGS_FOCUSABLE_SELECTOR)).filter(
      (el) =>
        !el.hasAttribute('disabled') &&
        el.getAttribute('aria-hidden') !== 'true' &&
        el.tabIndex !== -1,
    );

  const setPageInert = (locked: boolean) => {
    document.querySelectorAll<HTMLElement>(PAGE_INERT_SELECTOR).forEach((el) => {
      if (locked) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    });
  };

  const syncAnalyticsToggle = () => {
    if (!analyticsToggle) return;
    const consent = getCookieConsent();
    analyticsToggle.checked = consent === 'accepted';
  };

  const setBannerVisible = (visible: boolean) => {
    banner.classList.toggle('hidden', !visible);
    banner.setAttribute('aria-hidden', visible ? 'false' : 'true');
    document.body.classList.toggle('cookie-banner-open', visible);
    if (visible) fab.classList.add('hidden');
  };

  const setFabVisible = (visible: boolean) => {
    fab.classList.toggle('hidden', !visible);
  };

  const setSettingsVisible = (visible: boolean) => {
    settings.classList.toggle('hidden', !visible);
    settings.setAttribute('aria-hidden', visible ? 'false' : 'true');
    document.body.classList.toggle('cookie-settings-open', visible);
    setPageInert(visible);

    if (visible) {
      syncAnalyticsToggle();
      previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      document.addEventListener('keydown', onSettingsKeyDown);
      window.setTimeout(() => {
        if (settings.classList.contains('hidden')) return;
        settingsClose?.focus({ preventScroll: true });
      }, 0);
    } else {
      document.removeEventListener('keydown', onSettingsKeyDown);
      setPageInert(false);
      previouslyFocused?.focus({ preventScroll: true });
      previouslyFocused = null;
    }
  };

  const hideBanner = () => {
    setBannerVisible(false);
    document.removeEventListener('keydown', onBannerKeyDown);
  };

  const applyConsent = (accepted: boolean) => {
    if (!persistConsent(accepted)) return;

    hideBanner();
    setSettingsVisible(false);
    setFabVisible(true);
    settingsOpenedFromBanner = false;

    if (accepted && gaMeasurementId) {
      initGoogleAnalytics(gaMeasurementId);
    }
  };

  const openSettingsPanel = (fromBanner: boolean) => {
    settingsOpenedFromBanner = fromBanner;
    if (fromBanner) hideBanner();
    setSettingsVisible(true);
  };

  const closeSettingsPanel = () => {
    setSettingsVisible(false);
    if (settingsOpenedFromBanner && !getCookieConsent()) {
      setBannerVisible(true);
      document.addEventListener('keydown', onBannerKeyDown);
    } else if (getCookieConsent()) {
      setFabVisible(true);
    }
    settingsOpenedFromBanner = false;
  };

  const onBannerKeyDown = (event: KeyboardEvent) => {
    if (banner.classList.contains('hidden')) return;
    if (event.key !== 'Escape') return;
    event.preventDefault();
    applyConsent(false);
  };

  const onSettingsKeyDown = (event: KeyboardEvent) => {
    if (settings.classList.contains('hidden')) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeSettingsPanel();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = getSettingsFocusable();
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
    setBannerVisible(true);
    setFabVisible(false);
    document.addEventListener('keydown', onBannerKeyDown);
  } else {
    setFabVisible(true);
    if (gaMeasurementId) initGaIfConsented(gaMeasurementId);
  }

  accept?.addEventListener('click', () => applyConsent(true));
  decline?.addEventListener('click', () => applyConsent(false));
  openSettings?.addEventListener('click', () => openSettingsPanel(true));
  fab.addEventListener('click', () => openSettingsPanel(false));
  settingsClose?.addEventListener('click', closeSettingsPanel);
  settingsBackdrop?.addEventListener('click', closeSettingsPanel);

  enableAll?.addEventListener('click', () => {
    if (analyticsToggle) analyticsToggle.checked = true;
  });

  confirmSettings?.addEventListener('click', () => {
    applyConsent(Boolean(analyticsToggle?.checked));
  });

  declineSettings?.addEventListener('click', () => {
    if (analyticsToggle) analyticsToggle.checked = false;
    applyConsent(false);
  });

  acceptAllSettings?.addEventListener('click', () => {
    if (analyticsToggle) analyticsToggle.checked = true;
    applyConsent(true);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    const banner = document.getElementById('cookie-banner');
    const metrikaId = banner?.dataset.metrikaId;
    const gaId = banner?.dataset.gaId;
    if (metrikaId) initCookieBanner(metrikaId, gaId);
  }, { once: true });
} else {
  const banner = document.getElementById('cookie-banner');
  const metrikaId = banner?.dataset.metrikaId;
  const gaId = banner?.dataset.gaId;
  if (metrikaId) initCookieBanner(metrikaId, gaId);
}
