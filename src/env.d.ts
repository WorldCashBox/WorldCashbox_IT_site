/// <reference path="../.astro/types.d.ts" />

interface ImportMetaEnv {
  readonly PUBLIC_YANDEX_METRIKA_ID?: string;
  readonly PUBLIC_ASSISTANT_API_URL?: string;
  readonly PUBLIC_ASSISTANT_MODEL_URL?: string;
  readonly PUBLIC_ASSISTANT_AUDIO_URL?: string;
  readonly PUBLIC_ASSISTANT_IDLE_URL?: string;
  /** Bitrix24 incoming webhook, например https://your.bitrix24.ru/rest/1/xxxxx/ */
  readonly PUBLIC_BITRIX24_WEBHOOK_URL?: string;
  /** Универсальный JSON webhook, если Bitrix не используется */
  readonly PUBLIC_CONTACT_WEBHOOK_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface ViewTransition {
  finished: Promise<void>;
  ready: Promise<void>;
  skipTransition(): void;
}

interface Document {
  startViewTransition?(callback: () => void | Promise<void>): ViewTransition;
}
