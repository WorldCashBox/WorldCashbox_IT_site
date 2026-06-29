export function initMobileMenu() {
  const button = document.getElementById('mobile-menu-button');
  const menu = document.getElementById('mobile-menu');
  if (!button || !menu) return;

  const panel = menu.querySelector<HTMLElement>('.mobile-menu__panel');
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const closeDurationMs = prefersReduced ? 0 : 460;

  let previouslyFocused: HTMLElement | null = null;
  let closeTimer: number | null = null;
  let isClosing = false;

  const focusableSelector = 'a[href], button:not([disabled])';

  const getFocusable = () =>
    Array.from(menu.querySelectorAll<HTMLElement>(focusableSelector)).filter(
      (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
    );

  const isOpen = () => menu.classList.contains('is-open');

  const clearCloseTimer = () => {
    if (closeTimer === null) return;
    window.clearTimeout(closeTimer);
    closeTimer = null;
  };

  const finishClose = () => {
    clearCloseTimer();
    isClosing = false;
    menu.classList.remove('is-closing');
    menu.hidden = true;
  };

  const close = () => {
    if (!isOpen() && !isClosing) return;
    if (isClosing) return;

    menu.classList.remove('is-open');
    button.classList.remove('is-open');
    menu.setAttribute('aria-hidden', 'true');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Открыть меню');
    document.body.classList.remove('mobile-menu-open');
    document.removeEventListener('keydown', onKeyDown);

    const restoreFocus = previouslyFocused;
    previouslyFocused = null;

    if (prefersReduced || closeDurationMs === 0) {
      finishClose();
      restoreFocus?.focus();
      return;
    }

    isClosing = true;
    menu.classList.add('is-closing');

    const onPanelTransitionEnd = (event: TransitionEvent) => {
      if (event.target !== panel) return;
      if (event.propertyName !== 'opacity' && event.propertyName !== 'transform') return;
      panel?.removeEventListener('transitionend', onPanelTransitionEnd);
      finishClose();
      restoreFocus?.focus();
    };

    panel?.addEventListener('transitionend', onPanelTransitionEnd);
    closeTimer = window.setTimeout(() => {
      panel?.removeEventListener('transitionend', onPanelTransitionEnd);
      finishClose();
      restoreFocus?.focus();
    }, closeDurationMs);
  };

  const open = () => {
    if (isOpen() || isClosing) return;

    clearCloseTimer();
    isClosing = false;
    menu.classList.remove('is-closing');

    previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    menu.hidden = false;
    menu.setAttribute('aria-hidden', 'false');
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-label', 'Закрыть меню');

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        menu.classList.add('is-open');
        button.classList.add('is-open');
      });
    });

    document.body.classList.add('mobile-menu-open');
    document.addEventListener('keydown', onKeyDown);

    window.setTimeout(() => {
      if (!isOpen()) return;
      getFocusable()[0]?.focus();
    }, prefersReduced ? 0 : 120);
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

  menu.querySelectorAll('a[href]').forEach((link) => {
    link.addEventListener('click', close);
  });

  window.matchMedia('(min-width: 1024px)').addEventListener('change', (event) => {
    if (event.matches) close();
  });

  menu.setAttribute('aria-hidden', 'true');
  menu.hidden = true;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMobileMenu, { once: true });
} else {
  initMobileMenu();
}
