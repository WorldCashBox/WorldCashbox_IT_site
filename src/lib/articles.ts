export interface FaqItem {
  question: string;
  answer: string;
}

export interface ArticleSection {
  type: 'p' | 'h2' | 'h3' | 'ul';
  content: string | string[];
}

export interface Article {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt: string;
  keywords: string[];
  sections: ArticleSection[];
  faq?: FaqItem[];
  /** Кастомная OG-картинка (URL или путь). Иначе — /blog/og/{slug}.svg */
  ogImage?: string;
}
