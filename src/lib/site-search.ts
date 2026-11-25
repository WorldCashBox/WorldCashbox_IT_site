export interface SearchEntry {
  href: string;
  title: string;
  description: string;
  body?: string;
}

export const SEARCH_QUERY_LIMIT = 120;

function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().replaceAll('ё', 'е')
    .replace(/битрикс[\s-]*24/gu, 'bitrix24');
}

export function searchSite<T extends SearchEntry>(entries: readonly T[], query: string): T[] {
  const terms = [...new Set(normalize(query.slice(0, SEARCH_QUERY_LIMIT)).match(/[\p{L}\p{N}]+/gu))];
  if (terms.length === 0) return [];

  const matches: { entry: T; score: number }[] = [];
  for (const entry of entries) {
    const title = normalize(entry.title);
    const description = normalize(entry.description);
    const body = normalize(entry.body ?? '');
    let score = 0;
    for (const term of terms) {
      if (title.includes(term)) score += 10;
      else if (description.includes(term)) score += 3;
      else if (body.includes(term)) score += 1;
      else {
        score = 0;
        break;
      }
    }
    if (score > 0) matches.push({ entry, score });
  }

  return matches.sort((a, b) => b.score - a.score).map(({ entry }) => entry);
}
