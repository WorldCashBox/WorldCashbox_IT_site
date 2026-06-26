export const THEME_STORAGE_KEY = 'wcb-theme';

export type Theme = 'light' | 'dark';

let activeViewTransition: ViewTransition | null = null;

export function getStoredTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    if (value === 'light' || value === 'dark') return value;
  } catch {
    /* private mode */
  }
  return null;
}

export function getPreferredTheme(): Theme {
  const stored = getStoredTheme();
  if (stored) return stored;

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

export function persistTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* private mode */
  }
}

export function setTheme(theme: Theme, options?: { animate?: boolean; origin?: DOMRect }) {
  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  if (current === theme) {
    syncThemeToggleUi();
    return theme;
  }

  const shouldAnimate =
    options?.animate !== false &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    options?.origin != null;

  if (shouldAnimate && options?.origin) {
    void animateThemeChange(theme, options.origin);
    return theme;
  }

  persistTheme(theme);
  applyTheme(theme);
  syncThemeToggleUi();
  return theme;
}

export function toggleTheme(origin?: DOMRect): Theme {
  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const next: Theme = current === 'dark' ? 'light' : 'dark';
  setTheme(next, { origin });
  return next;
}

function getRevealRadius(x: number, y: number) {
  return (
    Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 32
  );
}

function setTransitionOrigin(origin: DOMRect) {
  const x = origin.left + origin.width / 2;
  const y = origin.top + origin.height / 2;
  const radius = getRevealRadius(x, y);
  const root = document.documentElement;

  root.style.setProperty('--theme-x', `${x}px`);
  root.style.setProperty('--theme-y', `${y}px`);
  root.style.setProperty('--theme-radius', `${radius}px`);
}

function clearTransitionOrigin() {
  const root = document.documentElement;
  root.style.removeProperty('--theme-x');
  root.style.removeProperty('--theme-y');
  root.style.removeProperty('--theme-radius');
}

const SCROLLBAR_VARS = [
  'scrollbar-track',
  'scrollbar-thumb',
  'scrollbar-thumb-hover',
  'scrollbar-thumb-active',
] as const;

function freezeScrollbarAppearance() {
  const root = document.documentElement;
  const style = getComputedStyle(root);

  for (const name of SCROLLBAR_VARS) {
    const value = style.getPropertyValue(`--${name}`).trim();
    if (value) root.style.setProperty(`--frozen-${name}`, value);
  }

  root.style.setProperty('--frozen-brand-500', style.getPropertyValue('--color-brand-500').trim());
  root.style.setProperty('--frozen-brand-400', style.getPropertyValue('--color-brand-400').trim());
}

function clearFrozenScrollbarAppearance() {
  const root = document.documentElement;

  for (const name of SCROLLBAR_VARS) {
    root.style.removeProperty(`--frozen-${name}`);
  }

  root.style.removeProperty('--frozen-brand-500');
  root.style.removeProperty('--frozen-brand-400');
}

async function animateThemeChange(next: Theme, origin: DOMRect) {
  const apply = () => {
    persistTheme(next);
    applyTheme(next);
    syncThemeToggleUi();
  };

  if (!document.startViewTransition) {
    apply();
    return;
  }

  activeViewTransition?.skipTransition();
  freezeScrollbarAppearance();
  setTransitionOrigin(origin);
  document.documentElement.classList.add('theme-transitioning');

  const transition = document.startViewTransition(apply);
  activeViewTransition = transition;

  try {
    await transition.finished;
  } catch {
    /* skipped */
  } finally {
    document.documentElement.classList.remove('theme-transitioning');
    clearFrozenScrollbarAppearance();
    clearTransitionOrigin();
    if (activeViewTransition === transition) activeViewTransition = null;
  }
}

export function syncThemeToggleUi() {
  const isDark = document.documentElement.dataset.theme === 'dark';

  document.querySelectorAll<HTMLElement>('[data-theme-toggle]').forEach((button) => {
    button.setAttribute('aria-pressed', String(isDark));
    button.setAttribute(
      'aria-label',
      isDark ? 'Включить светлую тему' : 'Включить тёмную тему',
    );
    button.setAttribute('title', isDark ? 'Светлая тема' : 'Тёмная тема');
    button.classList.toggle('is-dark', isDark);
  });
}

export function initThemeToggle() {
  applyTheme(getPreferredTheme());
  syncThemeToggleUi();

  document.querySelectorAll<HTMLElement>('[data-theme-toggle]').forEach((button) => {
    button.addEventListener('click', (event) => {
      const target = event.currentTarget;
      if (!(target instanceof HTMLElement)) return;
      toggleTheme(target.getBoundingClientRect());
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initThemeToggle(), { once: true });
} else {
  initThemeToggle();
}
