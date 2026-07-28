import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { NOINDEX_PATHS } from './src/data/site.ts';

const noindexSet = new Set(NOINDEX_PATHS);

/** Canonical policy: no trailing slash except site root. Keep sitemap in sync. */
function withoutTrailingSlash(url) {
  try {
    const u = new URL(url);
    if (u.pathname !== '/' && u.pathname.endsWith('/')) {
      u.pathname = u.pathname.replace(/\/+$/, '') || '/';
    }
    return u.href;
  } catch {
    return url.replace(/\/+$/, '');
  }
}

export default defineConfig({
  site: 'https://digital.worldcashbox.ru',
  build: {
    format: 'file',
  },
  trailingSlash: 'never',
  adapter: node({ mode: 'standalone' }),
  integrations: [
    sitemap({
      customPages: ['https://digital.worldcashbox.ru/blog'],
      filter: (page) => {
        try {
          const pathname = new URL(page).pathname.replace(/\/+$/, '') || '/';
          return !noindexSet.has(pathname) && !noindexSet.has(`${pathname}/`);
        } catch {
          return true;
        }
      },
      serialize(item) {
        item.url = withoutTrailingSlash(item.url);
        return item;
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      include: [
        'three',
        'three-stdlib',
        'three/examples/jsm/loaders/GLTFLoader.js',
        'three/examples/jsm/loaders/FBXLoader.js',
        'three/examples/jsm/utils/SkeletonUtils.js',
      ],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three') || id.includes('node_modules/three-stdlib')) {
              return 'vendor-three';
            }
          },
        },
      },
    },
    server: {
      proxy: {
        '/api/assistant': {
          target: 'http://127.0.0.1:3100',
          changeOrigin: true,
        },
        '/api/contact': {
          target: 'http://127.0.0.1:3100',
          changeOrigin: true,
        },
        '/api/health': {
          target: 'http://127.0.0.1:3100',
          changeOrigin: true,
        },
        '/api/content': {
          target: 'http://127.0.0.1:3100',
          changeOrigin: true,
        },
      },
    },
  },
});
