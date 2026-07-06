import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function extractStringField(block, field) {
  const match = block.match(new RegExp(`${field}:\\s*\\n?\\s*'((?:\\\\'|[^'])*)'`));
  return match ? match[1].replace(/\\'/g, "'") : '';
}

function extractFaqFromTs(content) {
  const items = [];
  const re = /question:\s*'((?:\\'|[^'])*)'[\s\S]*?answer:\s*\n?\s*'((?:\\'|[^'])*)'/g;
  let match;
  while ((match = re.exec(content)) !== null) {
    items.push({
      question: match[1].replace(/\\'/g, "'"),
      answer: match[2].replace(/\\'/g, "'"),
    });
  }
  return items;
}

function extractSiteInfo(content) {
  const pick = (field) => {
    const match = content.match(new RegExp(`${field}:\\s*\\n?\\s*'((?:\\\\'|[^'])*)'`));
    return match ? match[1].replace(/\\'/g, "'") : '';
  };

  return {
    name: pick('name'),
    description: pick('description'),
    phoneDisplay: pick('phoneDisplay'),
    email: pick('email'),
    locality: content.match(/locality:\s*'([^']+)'/)?.[1] ?? '',
    street: content.match(/street:\s*'([^']+)'/)?.[1] ?? '',
    areaServed: pick('areaServed'),
  };
}

function extractLandings(content) {
  const pages = [];
  const blockRe = /^\s{2}([a-z0-9]+):\s*\{/gm;
  const indices = [...content.matchAll(blockRe)].map((m) => ({
    key: m[1],
    start: m.index,
  }));

  for (let i = 0; i < indices.length; i += 1) {
    const { key, start } = indices[i];
    const end = indices[i + 1]?.start ?? content.length;
    const block = content.slice(start, end);

    if (!block.includes("slug:")) continue;

    const slug = extractStringField(block, 'slug') || key;
    const h1 = extractStringField(block, 'h1');
    const h1Accent = extractStringField(block, 'h1Accent');
    const intro = extractStringField(block, 'intro');
    const subtitle = extractStringField(block, 'subtitle');

    const faq = [];
    const faqRe = /question:\s*'((?:\\'|[^'])*)'[\s\S]*?answer:\s*\n?\s*'((?:\\'|[^'])*)'/g;
    let faqMatch;
    while ((faqMatch = faqRe.exec(block)) !== null) {
      faq.push({
        question: faqMatch[1].replace(/\\'/g, "'"),
        answer: faqMatch[2].replace(/\\'/g, "'"),
      });
    }

    if (h1 || intro) {
      pages.push({ slug, h1, h1Accent, subtitle, intro, faq });
    }
  }

  return pages;
}

function build() {
  const faqJson = JSON.parse(read('assistant-server/faq.json'));
  const faqTs = extractFaqFromTs(read('src/data/faq.ts'));
  const site = extractSiteInfo(read('src/data/site.ts'));
  const landings = extractLandings(read('src/data/landings.ts'));

  const lines = [
    '# База знаний WorldCashbox (digital.worldcashbox.ru)',
    '',
    `_Сгенерировано: ${new Date().toISOString()}_`,
    '',
    '## Компания',
    '',
    `- Название: ${site.name}`,
    `- Описание: ${site.description}`,
    `- Телефон: ${site.phoneDisplay}`,
    `- Email: ${site.email}`,
    `- Адрес: ${site.locality}, ${site.street}`,
    `- География: ${site.areaServed}`,
  ];

  lines.push('', '## Частые вопросы (виджет)', '');
  for (const entry of faqJson.entries) {
    if (entry.id === 'fallback') continue;
    lines.push(`### ${entry.label}`, '', entry.answer, '');
  }

  lines.push('## FAQ на главной', '');
  for (const item of faqTs) {
    lines.push(`**${item.question}**`, '', item.answer, '');
  }

  lines.push('## Услуги', '');
  for (const page of landings) {
    const title = [page.h1, page.h1Accent].filter(Boolean).join(' ');
    lines.push(`### ${title} (/${page.slug})`, '');
    if (page.subtitle) lines.push(page.subtitle, '');
    if (page.intro) lines.push(page.intro, '');
    if (page.faq.length > 0) {
      lines.push('', 'Вопросы по услуге:');
      for (const item of page.faq) {
        lines.push(`- **${item.question}** — ${item.answer}`);
      }
    }
    lines.push('');
  }

  const outPath = path.join(__dirname, 'knowledge-base.md');
  fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
  console.log(`Wrote ${outPath} (${lines.length} lines)`);
}

build();
