import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { NOINDEX_PATHS } from './src/data/site.ts';

const noindexSet = new Set(NOINDEX_PATHS);

export default defineConfig({
  site: 'https://worldcashbox24.ru',
  integrations: [
    sitemap({
      filter: (page) => {
        try {
          const pathname = new URL(page).pathname;
          return !noindexSet.has(pathname);
        } catch {
          return true;
        }
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      include: ['three', 'three-stdlib'],
    },
    server: {
      proxy: {
        '/api/assistant': {
          target: 'http://127.0.0.1:3100',
          changeOrigin: true,
        },
      },
    },
  },
});
