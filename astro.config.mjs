import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { NOINDEX_PATHS } from './src/data/site.ts';
import { toCanonicalUrl } from './src/lib/canonical.ts';

const noindexSet = new Set(NOINDEX_PATHS);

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
        item.url = toCanonicalUrl(item.url);
        try {
          const pathname = new URL(item.url).pathname.replace(/\/+$/, '') || '/';
          if (pathname === '/') {
            item.changefreq = 'weekly';
            item.priority = 1.0;
          } else if (
            pathname === '/services' ||
            pathname === '/industries' ||
            pathname === '/regions' ||
            pathname === '/blog'
          ) {
            item.changefreq = 'weekly';
            item.priority = 0.9;
          } else if (
            pathname.startsWith('/services/') ||
            pathname.startsWith('/industries/') ||
            pathname.startsWith('/regions/')
          ) {
            item.changefreq = 'monthly';
            item.priority = 0.8;
          } else if (pathname.startsWith('/blog/') || pathname.startsWith('/cases/')) {
            item.changefreq = 'monthly';
            item.priority = 0.7;
          } else {
            item.changefreq = 'monthly';
            item.priority = 0.5;
          }
        } catch {
          /* keep defaults */
        }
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
        '/api/site-builder': {
          target: 'http://127.0.0.1:3100',
          changeOrigin: true,
        },
      },
    },
  },
});
