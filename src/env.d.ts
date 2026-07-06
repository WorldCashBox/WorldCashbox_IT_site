/// <reference path="../.astro/types.d.ts" />

interface ImportMetaEnv {
  readonly PUBLIC_YANDEX_METRIKA_ID?: string;
  readonly PUBLIC_ASSISTANT_API_URL?: string;
  readonly PUBLIC_ASSISTANT_MODEL_URL?: string;
  readonly PUBLIC_ASSISTANT_AUDIO_URL?: string;
  readonly PUBLIC_ASSISTANT_IDLE_URL?: string;
  /** Переопределение URL API заявок (по умолчанию /api/contact) */
  readonly PUBLIC_CONTACT_API_URL?: string;
  /** Web3Forms access key — заявки на почту без своего SMTP (https://web3forms.com) */
  readonly PUBLIC_WEB3FORMS_ACCESS_KEY?: string;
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
