/**
 * Canonical policy (Meta + sitemap):
 * - strip /index.html and *.html from Astro build.format=file
 * - no trailing slash; site root → origin without slash
 */
export function toCanonicalUrl(href: string): string {
  try {
    const u = new URL(href);
    let path = u.pathname;

    if (path.endsWith('/index.html')) {
      path = path.slice(0, -'/index.html'.length) || '/';
    } else if (path.endsWith('.html')) {
      path = path.slice(0, -'.html'.length) || '/';
    }

    if (path !== '/' && path.endsWith('/')) {
      path = path.replace(/\/+$/, '') || '/';
    }

    u.pathname = path;
    u.hash = '';
    if (u.pathname === '/') return u.origin;
    return u.href;
  } catch {
    return href.replace(/\/index\.html$/i, '').replace(/\.html$/i, '').replace(/\/+$/, '') || href;
  }
}
