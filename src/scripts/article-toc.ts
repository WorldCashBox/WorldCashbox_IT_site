export function initArticleToc() {
  if (typeof window === 'undefined') return;

  const roots = document.querySelectorAll<HTMLElement>('[data-article-toc]');
  if (!roots.length) return;

  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-toc-link]'));
  if (!links.length) return;

  const headings = links
    .map((link) => {
      const id = link.dataset.tocLink;
      if (!id) return null;
      const el = document.getElementById(id);
      return el ? { id, el, links: links.filter((l) => l.dataset.tocLink === id) } : null;
    })
    .filter((item): item is { id: string; el: HTMLElement; links: HTMLAnchorElement[] } => item !== null);

  if (!headings.length) return;

  const setActive = (id: string | null) => {
    links.forEach((link) => {
      const active = link.dataset.tocLink === id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  };

  const syncFromScroll = () => {
    const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--site-header-height'), 10) || 72;
    const marker = window.scrollY + offset + 24;
    let current: string | null = headings[0]?.id ?? null;

    for (const heading of headings) {
      if (heading.el.offsetTop <= marker) current = heading.id;
    }

    setActive(current);
  };

  if ('IntersectionObserver' in window) {
    const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--site-header-height'), 10) || 72;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible.length > 0) {
          setActive(visible[0].target.id);
          return;
        }

        syncFromScroll();
      },
      {
        rootMargin: `-${offset + 8}px 0px -55% 0px`,
        threshold: [0, 1],
      },
    );

    headings.forEach((h) => observer.observe(h.el));
  }

  window.addEventListener('scroll', syncFromScroll, { passive: true });
  syncFromScroll();

  links.forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.getAttribute('href')?.slice(1);
      if (!id) return;
      const target = document.getElementById(id);
      if (!target) return;

      event.preventDefault();
      const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--site-header-height'), 10) || 72;
      const top = target.getBoundingClientRect().top + window.scrollY - offset - 12;
      window.scrollTo({ top, behavior: 'smooth' });
      history.replaceState(null, '', `#${id}`);
      setActive(id);
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initArticleToc);
} else {
  initArticleToc();
}
