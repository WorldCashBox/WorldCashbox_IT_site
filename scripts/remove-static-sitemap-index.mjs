#!/usr/bin/env node
/** Remove static sitemap-index so SSR route in src/pages/sitemap-index.xml.ts handles it. */
import { unlinkSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'dist', 'client', 'sitemap-index.xml');

if (existsSync(target)) {
  unlinkSync(target);
  console.log('removed static', target, '(SSR sitemap-index.xml.ts owns this URL)');
}
