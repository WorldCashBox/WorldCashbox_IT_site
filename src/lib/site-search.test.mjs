import assert from 'node:assert/strict';
import { test } from 'node:test';
import { searchSite } from './site-search.ts';

const entries = [
  { href: '/blog/crm', title: 'Выбор системы', description: 'Внедрение Битрикс24', body: 'Сверка остатков ночью' },
  { href: '/services/bitrix24', title: 'Внедрение Bitrix24', description: 'Настроим CRM' },
  { href: '/services/ai', title: 'AI-агенты и ИИ-ассистенты', description: 'Настроим приём заявок' },
];

test('prioritizes titles and ignores case', () => {
  const links = searchSite(entries, ' БИТРИКС24 ').map(({ href }) => href);
  assert.deepEqual(links, ['/services/bitrix24', '/blog/crm']);
});

test('finds article text and requires every query term', () => {
  assert.equal(searchSite(entries, 'битрикс24 остатки').length, 0);
  assert.equal(searchSite(entries, 'ночью битрикс24')[0]?.href, '/blog/crm');
});

test('handles compound terms, ё, and empty queries', () => {
  assert.equal(searchSite(entries, 'AI-агент прием')[0]?.href, '/services/ai');
  for (const query of ['', '  ', '?!', 'несуществующий']) {
    assert.deepEqual(searchSite(entries, query), []);
  }
});
