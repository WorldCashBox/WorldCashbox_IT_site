export function initArticleToc() {
  if (typeof window === 'undefined') return;
  if (document.documentElement.dataset.articleTocInit === 'true') return;
  document.documentElement.dataset.articleTocInit = 'true';

  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-toc-link]'));
  if (!links.length) return;

  const headings = links
    .map((link) => {
      const id = link.dataset.tocLink;
      if (!id) return null;
      const el = document.getElementById(id);
      return el ? { id, el } : null;
    })
    .filter((item, index, arr): item is { id: string; el: HTMLElement } => {
      if (!item) return false;
      return arr.findIndex((x) => x?.id === item.id) === index;
    });

  if (!headings.length) return;

  const desktopScroll = document.querySelector<HTMLElement>('.article-toc__scroll');
  let lastActiveId: string | null = null;

  const headerOffset = () => {
    const header = document.querySelector<HTMLElement>('.site-header');
    return (header?.getBoundingClientRect().height ?? 72) + 16;
  };

  const setActive = (id: string | null) => {
    if (!id || id === lastActiveId) return;
    lastActiveId = id;

    links.forEach((link) => {
      const active = link.dataset.tocLink === id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });

    if (!desktopScroll) return;
    const activeLink = desktopScroll.querySelector<HTMLElement>(`[data-toc-link="${id}"]`);
    if (!activeLink) return;

    const linkTop = activeLink.offsetTop;
    const linkBottom = linkTop + activeLink.offsetHeight;
    const viewTop = desktopScroll.scrollTop;
    const viewBottom = viewTop + desktopScroll.clientHeight;

    if (linkTop < viewTop + 8 || linkBottom > viewBottom - 8) {
      desktopScroll.scrollTo({
        top: linkTop - desktopScroll.clientHeight / 2 + activeLink.offsetHeight / 2,
        behavior: 'smooth',
      });
    }
  };

  const syncFromScroll = () => {
    const marker = headerOffset();
    let current = headings[0].id;

    for (const heading of headings) {
      const { top } = heading.el.getBoundingClientRect();
      if (top <= marker) current = heading.id;
    }

    setActive(current);
  };

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      syncFromScroll();
      ticking = false;
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  syncFromScroll();

  links.forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.getAttribute('href')?.slice(1);
      if (!id) return;
      const target = document.getElementById(id);
      if (!target) return;

      event.preventDefault();
      const top = target.getBoundingClientRect().top + window.scrollY - headerOffset() + 4;
      window.scrollTo({ top, behavior: 'smooth' });
      history.replaceState(null, '', `#${id}`);
      lastActiveId = null;
      setActive(id);
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initArticleToc);
} else {
  initArticleToc();
}
