const SHELL_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const SHELL_DURATION = 480;
const MOBILE_QUERY = '(max-width: 640px)';
const DESKTOP_PANEL_WIDTH = 360; // 22.5rem
const DESKTOP_PANEL_MAX_HEIGHT = 640; // 40rem

export type ShellState = 'closed' | 'opening' | 'open' | 'closing';

type ShellElements = {
  root: HTMLElement;
  shell: HTMLElement;
  toggle: HTMLButtonElement;
  panel: HTMLElement;
};

function isMobile(): boolean {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function applyShellMetrics(
  shell: HTMLElement,
  width: number,
  height: number,
  radius: string,
  animate: boolean,
): void {
  shell.style.transition = animate
    ? `width ${SHELL_DURATION}ms ${SHELL_EASE}, height ${SHELL_DURATION}ms ${SHELL_EASE}, border-radius ${SHELL_DURATION}ms ${SHELL_EASE}, box-shadow ${SHELL_DURATION}ms ${SHELL_EASE}`
    : 'none';

  shell.style.width = `${Math.round(width)}px`;
  shell.style.height = `${Math.round(height)}px`;
  shell.style.borderRadius = radius;
}

function measureClosedSize(toggle: HTMLButtonElement): { width: number; height: number } {
  return {
    width: toggle.offsetWidth,
    height: toggle.offsetHeight,
  };
}

function measureOpenSize(): { width: number; height: number; radius: string } {
  if (isMobile()) {
    return {
      width: window.innerWidth,
      height: window.innerHeight,
      radius: '0px',
    };
  }

  return {
    width: Math.min(DESKTOP_PANEL_WIDTH, window.innerWidth - 32),
    height: Math.min(DESKTOP_PANEL_MAX_HEIGHT, window.innerHeight - 96),
    radius: '1.25rem',
  };
}

function waitForShellTransition(shell: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      shell.removeEventListener('transitionend', onEnd);
      resolve();
    };

    const onEnd = (event: TransitionEvent) => {
      if (event.target !== shell) return;
      if (event.propertyName === 'width' || event.propertyName === 'height') {
        finish();
      }
    };

    shell.addEventListener('transitionend', onEnd);
    window.setTimeout(finish, SHELL_DURATION + 80);
  });
}

export function initAssistantShell(elements: ShellElements): {
  syncClosedSize: () => void;
  open: () => Promise<void>;
  close: () => Promise<void>;
  isAnimating: () => boolean;
} {
  const { root, shell, toggle, panel } = elements;
  let animating = false;

  const syncClosedSize = () => {
    if (shell.dataset.state === 'open' || shell.dataset.state === 'opening') return;
    const closed = measureClosedSize(toggle);
    applyShellMetrics(shell, closed.width, closed.height, '999px', false);
  };

  const setPanelVisible = (visible: boolean) => {
    panel.hidden = !visible;
    panel.setAttribute('aria-hidden', visible ? 'false' : 'true');
  };

  const finishOpen = () => {
    shell.dataset.state = 'open';
    toggle.classList.add('assistant-toggle--hidden');
    toggle.setAttribute('tabindex', '-1');
    setPanelVisible(true);
    animating = false;
  };

  const finishClose = () => {
    shell.dataset.state = 'closed';
    root.classList.remove('assistant-root--open');
    toggle.classList.remove('assistant-toggle--hidden');
    toggle.setAttribute('tabindex', '0');
    setPanelVisible(false);
    syncClosedSize();
    animating = false;
  };

  const open = async () => {
    if (animating || shell.dataset.state === 'open') return;
    animating = true;

    const closed = measureClosedSize(toggle);
    applyShellMetrics(shell, closed.width, closed.height, '999px', false);

    shell.dataset.state = 'opening';
    root.classList.add('assistant-root--open');
    toggle.setAttribute('aria-expanded', 'true');
    setPanelVisible(true);

    const target = measureOpenSize();

    if (prefersReducedMotion()) {
      applyShellMetrics(shell, target.width, target.height, target.radius, false);
      finishOpen();
      return;
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        applyShellMetrics(shell, target.width, target.height, target.radius, true);
      });
    });

    await waitForShellTransition(shell);
    finishOpen();
  };

  const close = async () => {
    if (animating || shell.dataset.state === 'closed') return;
    animating = true;

    shell.dataset.state = 'closing';
    toggle.classList.remove('assistant-toggle--hidden');
    toggle.setAttribute('tabindex', '0');
    toggle.setAttribute('aria-expanded', 'false');

    const closed = measureClosedSize(toggle);

    if (prefersReducedMotion()) {
      applyShellMetrics(shell, closed.width, closed.height, '999px', false);
      finishClose();
      return;
    }

    requestAnimationFrame(() => {
      applyShellMetrics(shell, closed.width, closed.height, '999px', true);
    });

    await waitForShellTransition(shell);
    finishClose();
  };

  syncClosedSize();
  window.addEventListener('resize', () => {
    if (shell.dataset.state === 'open') {
      const target = measureOpenSize();
      applyShellMetrics(shell, target.width, target.height, target.radius, false);
      return;
    }
    syncClosedSize();
  });

  return {
    syncClosedSize,
    open,
    close,
    isAnimating: () => animating,
  };
}
