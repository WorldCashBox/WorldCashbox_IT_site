export interface FaqItem {
  question: string;
  answer: string;
}

export interface ArticleCoverImage {
  src: string;
  alt?: string;
}

export interface ArticleSection {
  type: 'p' | 'h2' | 'h3' | 'ul' | 'image';
  content?: string | string[];
  src?: string;
  alt?: string;
  caption?: string;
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
  coverImage?: ArticleCoverImage;
  /** Кастомная OG-картинка (URL или путь). Иначе — coverImage или /blog/og/{slug} */
  ogImage?: string;
}
