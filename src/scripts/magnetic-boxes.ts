const BOX_COUNT = 12;
const BOX_W = 128;
const BOX_H = 60;
const MAGNET_RADIUS = 165;
const MAGNET_RADIUS_SQ = MAGNET_RADIUS * MAGNET_RADIUS;

const STATIC_LAYOUT: Array<{ x: number; y: number }> = [
  { x: 0.06, y: 0.1 },
  { x: 0.68, y: 0.06 },
  { x: 0.38, y: 0.22 },
  { x: 0.82, y: 0.28 },
  { x: 0.12, y: 0.38 },
  { x: 0.52, y: 0.44 },
  { x: 0.76, y: 0.5 },
  { x: 0.24, y: 0.56 },
  { x: 0.04, y: 0.68 },
  { x: 0.44, y: 0.72 },
  { x: 0.7, y: 0.78 },
  { x: 0.18, y: 0.84 },
];

const FALLBACK_BOXES = [
  { label: 'CRM', href: '/services/crm' },
  { label: 'Сайты', href: '/services/websites' },
  { label: 'Боты', href: '/services/bots' },
  { label: 'ИИ', href: '/services/ai' },
] as const;

interface MagneticBoxItem {
  label: string;
  href: string;
}

function isStaticMode() {
  return (
    window.matchMedia('(max-width: 767px)').matches ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function readBoxes(container: HTMLElement): MagneticBoxItem[] {
  try {
    const raw = container.dataset.boxes ?? container.dataset.labels;
    if (!raw) return [...FALLBACK_BOXES];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return [...FALLBACK_BOXES];

    if (typeof parsed[0] === 'string') {
      return (parsed as string[]).map((label) => ({
        label,
        href: FALLBACK_BOXES.find((item) => item.label === label)?.href ?? '/services',
      }));
    }

    return parsed
      .filter((item): item is MagneticBoxItem => {
        if (!item || typeof item !== 'object') return false;
        const record = item as Record<string, unknown>;
        return typeof record.label === 'string' && typeof record.href === 'string';
      })
      .map((item) => ({ label: item.label, href: item.href }));
  } catch {
    return [...FALLBACK_BOXES];
  }
}

interface Box {
  el: HTMLAnchorElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
}

function boxSize(el: HTMLElement) {
  const w = el.offsetWidth || BOX_W;
  const h = el.offsetHeight || BOX_H;
  return { w, h };
}

function createBoxEl(item: MagneticBoxItem): HTMLAnchorElement {
  const el = document.createElement('a');
  el.className = 'magnetic-boxes__box';
  el.href = item.href;
  el.title = `${item.label} — открыть услугу`;
  el.setAttribute('aria-label', `${item.label} — перейти к услуге`);
  // Pointer/click affordance only — primary keyboard nav is header + direction chips.
  el.tabIndex = -1;

  const label = document.createElement('span');
  label.className = 'magnetic-boxes__label';
  label.textContent = item.label;
  el.appendChild(label);

  const cue = document.createElement('span');
  cue.className = 'magnetic-boxes__cue';
  cue.setAttribute('aria-hidden', 'true');
  cue.textContent = '→';
  el.appendChild(cue);

  return el;
}

function initStaticMagneticBoxes(container: HTMLElement): () => void {
  const layer = document.createElement('div');
  layer.className = 'magnetic-boxes__layer';
  container.appendChild(layer);

  const boxes = readBoxes(container);
  const count = Math.min(BOX_COUNT, boxes.length, STATIC_LAYOUT.length);

  const placeBoxes = () => {
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (!cw || !ch) return;

    const sample = layer.querySelector<HTMLElement>('.magnetic-boxes__box');
    const { w, h } = sample ? boxSize(sample) : { w: BOX_W, h: BOX_H };
    const maxX = Math.max(cw - w, 0);
    const maxY = Math.max(ch - h, 0);

    layer.querySelectorAll<HTMLElement>('.magnetic-boxes__box').forEach((el, index) => {
      const slot = STATIC_LAYOUT[index % STATIC_LAYOUT.length];
      const x = Math.min(slot.x * maxX, maxX);
      const y = Math.min(slot.y * maxY, maxY);
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    });
  };

  for (let i = 0; i < count; i++) {
    const item = boxes[i] ?? FALLBACK_BOXES[i % FALLBACK_BOXES.length];
    layer.appendChild(createBoxEl(item));
  }

  placeBoxes();
  window.addEventListener('resize', placeBoxes, { passive: true });

  return () => {
    window.removeEventListener('resize', placeBoxes);
    layer.remove();
  };
}

export function initMagneticBoxes(container: HTMLElement): () => void {
  if (isStaticMode()) {
    return initStaticMagneticBoxes(container);
  }

  const layer = document.createElement('div');
  layer.className = 'magnetic-boxes__layer';
  container.appendChild(layer);

  const boxes: Box[] = [];
  let mouse = { x: -9999, y: -9999 };
  let frameId = 0;
  let visible = false;
  let cachedSize = { w: BOX_W, h: BOX_H };
  let cachedBounds = { maxX: 0, maxY: 0 };

  const refreshBounds = () => {
    cachedSize = boxes[0] ? boxSize(boxes[0].el) : { w: BOX_W, h: BOX_H };
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const flyZoneHeight = Math.max(ch * 0.62, cachedSize.h + 48);
    cachedBounds = {
      maxX: Math.max(cw - cachedSize.w, 0),
      maxY: Math.max(Math.min(flyZoneHeight, ch) - cachedSize.h, 0),
    };
  };

  const items = readBoxes(container);
  const count = Math.min(BOX_COUNT, items.length);

  for (let i = 0; i < count; i++) {
    const item = items[i] ?? FALLBACK_BOXES[i % FALLBACK_BOXES.length];
    const el = createBoxEl(item);
    layer.appendChild(el);

    boxes.push({
      el,
      x: 0,
      y: 0,
      vx: (Math.random() - 0.5) * 0.85,
      vy: (Math.random() - 0.5) * 0.85,
      active: false,
    });
  }

  refreshBounds();
  boxes.forEach((b) => {
    b.x = Math.random() * (cachedBounds.maxX || 1);
    b.y = Math.random() * (cachedBounds.maxY || 1);
    b.el.style.transform = `translate3d(${b.x}px, ${b.y}px, 0)`;
  });

  const setActive = (box: Box, active: boolean) => {
    if (box.active === active) return;
    box.active = active;
    box.el.classList.toggle('is-active', active);
  };

  const tick = () => {
    if (!visible) {
      frameId = 0;
      return;
    }

    frameId = requestAnimationFrame(tick);
    const { w, h } = cachedSize;
    const { maxX, maxY } = cachedBounds;
    const halfW = w / 2;
    const halfH = h / 2;

    for (const b of boxes) {
      b.x += b.vx;
      b.y += b.vy;

      if (b.x <= 0 || b.x >= maxX) b.vx *= -1;
      if (b.y <= 0 || b.y >= maxY) b.vy *= -1;

      b.x = Math.min(Math.max(b.x, 0), maxX);
      b.y = Math.min(Math.max(b.y, 0), maxY);

      const dx = mouse.x - (b.x + halfW);
      const dy = mouse.y - (b.y + halfH);
      const distSq = dx * dx + dy * dy;

      if (distSq < MAGNET_RADIUS_SQ) {
        b.x += dx * 0.018;
        b.y += dy * 0.018;
        setActive(b, true);
      } else {
        setActive(b, false);
      }

      b.el.style.transform = `translate3d(${b.x}px, ${b.y}px, 0)`;
    }
  };

  const start = () => {
    if (frameId) return;
    frameId = requestAnimationFrame(tick);
  };

  const stop = () => {
    if (!frameId) return;
    cancelAnimationFrame(frameId);
    frameId = 0;
  };

  const syncMouse = (clientX: number, clientY: number) => {
    const rect = container.getBoundingClientRect();
    const inside =
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom;

    if (!inside) {
      mouse.x = -9999;
      mouse.y = -9999;
      return;
    }

    mouse.x = clientX - rect.left;
    mouse.y = clientY - rect.top;
  };

  const onMouseMove = (e: MouseEvent) => syncMouse(e.clientX, e.clientY);

  const onResize = () => {
    refreshBounds();
    boxes.forEach((b) => {
      b.x = Math.min(b.x, cachedBounds.maxX);
      b.y = Math.min(b.y, cachedBounds.maxY);
    });
  };

  const observer = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? false;
      if (visible) start();
      else stop();
    },
    { threshold: 0.05 },
  );

  window.addEventListener('mousemove', onMouseMove, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  observer.observe(container);

  visible = true;
  start();

  return () => {
    stop();
    observer.disconnect();
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('resize', onResize);
    layer.remove();
  };
}

export function bootMagneticBoxes() {
  const nodes = document.querySelectorAll<HTMLElement>('[data-magnetic-boxes]:not([data-boxes-ready])');
  const cleanups: Array<() => void> = [];

  nodes.forEach((node) => {
    node.setAttribute('data-boxes-ready', 'true');
    cleanups.push(initMagneticBoxes(node));
  });

  return () => cleanups.forEach((fn) => fn());
}

function bootMagneticBoxesFromDom() {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => bootMagneticBoxes());
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootMagneticBoxesFromDom, { once: true });
} else {
  bootMagneticBoxesFromDom();
}
