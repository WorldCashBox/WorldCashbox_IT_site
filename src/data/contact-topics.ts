/** Темы заявки с формы контактов — единый список для UI и API. */

export const CONTACT_TOPICS = [
  { id: 'website', label: 'Сайт' },
  { id: 'crm', label: 'CRM' },
  { id: 'bot', label: 'Бот' },
  { id: 'custom', label: 'Своя разработка' },
  { id: 'other', label: 'Другое' },
] as const;

export type ContactTopicId = (typeof CONTACT_TOPICS)[number]['id'];

const TOPIC_IDS = new Set<string>(CONTACT_TOPICS.map((topic) => topic.id));

/** Подсказка темы с лендинга услуги (можно сменить в форме). */
const SERVICE_TOPIC_HINTS: Record<string, ContactTopicId> = {
  websites: 'website',
  crm: 'crm',
  bitrix24: 'crm',
  ai: 'bot',
  amocrm: 'crm',
  bots: 'bot',
  development: 'custom',
};

export function isContactTopicId(value: string | undefined | null): value is ContactTopicId {
  return Boolean(value && TOPIC_IDS.has(value));
}

export function contactTopicLabel(id: string | undefined | null): string | undefined {
  if (!isContactTopicId(id)) return undefined;
  return CONTACT_TOPICS.find((topic) => topic.id === id)?.label;
}

export function defaultTopicForServiceSlug(slug: string | undefined): ContactTopicId | undefined {
  if (!slug) return undefined;
  return SERVICE_TOPIC_HINTS[slug];
}

/** Темы, где просим коротко уточнить задачу. */
export function topicNeedsDetail(id: string | undefined | null): boolean {
  return id === 'custom' || id === 'other';
}

export function topicDetailCopy(id: string | undefined | null): {
  label: string;
  placeholder: string;
} {
  if (id === 'custom') {
    return {
      label: 'Что разработать? *',
      placeholder: 'Например: личный кабинет, обмен с 1С, мобильное приложение…',
    };
  }
  return {
    label: 'О чём речь? *',
    placeholder: 'В двух словах — что нужно',
  };
}
