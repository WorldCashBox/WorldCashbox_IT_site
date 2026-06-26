export function initMobileMenu() {
  const button = document.getElementById('mobile-menu-button');
  const menu = document.getElementById('mobile-menu');
  if (!button || !menu) return;

  let previouslyFocused: HTMLElement | null = null;

  const focusableSelector = 'a[href], button:not([disabled])';

  const getFocusable = () =>
    Array.from(menu.querySelectorAll<HTMLElement>(focusableSelector)).filter(
      (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
    );

  const isOpen = () => !menu.classList.contains('hidden');

  const close = () => {
    if (!isOpen()) return;

    menu.classList.add('hidden');
    menu.setAttribute('aria-hidden', 'true');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Открыть меню');
    document.body.classList.remove('mobile-menu-open');
    document.removeEventListener('keydown', onKeyDown);

    previouslyFocused?.focus();
    previouslyFocused = null;
  };

  const open = () => {
    if (isOpen()) return;

    previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    menu.classList.remove('hidden');
    menu.setAttribute('aria-hidden', 'false');
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-label', 'Закрыть меню');
    document.body.classList.add('mobile-menu-open');
    document.addEventListener('keydown', onKeyDown);

    getFocusable()[0]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isOpen()) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      close();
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

  button.addEventListener('click', () => {
    if (isOpen()) close();
    else open();
  });

  menu.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', close);
  });

  window.matchMedia('(min-width: 1024px)').addEventListener('change', (event) => {
    if (event.matches) close();
  });

  menu.setAttribute('aria-hidden', 'true');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMobileMenu, { once: true });
} else {
  initMobileMenu();
}
