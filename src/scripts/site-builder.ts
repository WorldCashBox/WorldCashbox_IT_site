import { submitContactForm } from '@/scripts/contact-form';

type Turn = { role: 'user' | 'assistant'; content: string };
type LandingDraft = {
  businessName: string;
  industry: string;
  tone: string;
  template?: BuilderTemplate;
  palette?: BuilderPalette;
  /** Backward compatibility with drafts saved before palette controls. */
  theme?: 'lime' | 'ocean' | 'amber';
  hero: { headline: string; subheadline: string; cta: string };
  benefits: string[];
  services: Array<{ title: string; description: string }>;
  about: string;
  contactPrompt: string;
};

type BuilderTemplate = 'business' | 'tech' | 'premium';
type BuilderPalette = 'lime' | 'ocean' | 'amber' | 'violet' | 'graphite';

type BuilderState = {
  history: Turn[];
  draft: LandingDraft | null;
  userTurns: number;
  template: BuilderTemplate;
  palette: BuilderPalette;
  variant: number;
};

const STORAGE_KEY = 'wcb-site-builder-v1';
const TEMPLATES: BuilderTemplate[] = ['business', 'tech', 'premium'];
const PALETTES: BuilderPalette[] = ['lime', 'ocean', 'amber', 'violet', 'graphite'];
const root = document.querySelector<HTMLElement>('[data-site-builder]');

if (root) {
  const messages = root.querySelector<HTMLElement>('[data-builder-messages]')!;
  const suggestions = root.querySelector<HTMLElement>('[data-builder-suggestions]')!;
  const form = root.querySelector<HTMLFormElement>('[data-builder-form]')!;
  const input = root.querySelector<HTMLTextAreaElement>('[data-builder-input]')!;
  const sendButton = root.querySelector<HTMLButtonElement>('[data-builder-send]')!;
  const generateRow = root.querySelector<HTMLElement>('[data-builder-generate-row]')!;
  const generateButton = root.querySelector<HTMLButtonElement>('[data-builder-generate]')!;
  const readyCopy = root.querySelector<HTMLElement>('[data-builder-ready-copy]')!;
  const errorBox = root.querySelector<HTMLElement>('[data-builder-error]')!;
  const empty = root.querySelector<HTMLElement>('[data-builder-empty]')!;
  const loading = root.querySelector<HTMLElement>('[data-builder-loading]')!;
  const preview = root.querySelector<HTMLElement>('[data-builder-preview]')!;
  const draftBrowser = root.querySelector<HTMLElement>('.draft-browser')!;
  const stageNote = root.querySelector<HTMLElement>('[data-builder-stage-note]')!;
  const stylebar = root.querySelector<HTMLElement>('[data-builder-stylebar]')!;
  const leadForm = root.querySelector<HTMLFormElement>('[data-builder-lead]')!;
  const leadResult = root.querySelector<HTMLElement>('[data-builder-lead-result]')!;

  let state: BuilderState = loadState();
  let busy = false;

  function loadState(): BuilderState {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '');
      if (parsed && Array.isArray(parsed.history)) {
        return {
          history: parsed.history.slice(-10),
          draft: parsed.draft ?? null,
          userTurns: Number(parsed.userTurns) || 0,
          template: TEMPLATES.includes(parsed.template) ? parsed.template : 'business',
          palette: PALETTES.includes(parsed.palette)
            ? parsed.palette
            : PALETTES.includes(parsed.draft?.palette)
              ? parsed.draft.palette
              : PALETTES.includes(parsed.draft?.theme)
                ? parsed.draft.theme
                : 'lime',
          variant: Number(parsed.variant) || 0,
        };
      }
    } catch {
      // A corrupt browser draft should never block a fresh session.
    }
    return {
      history: [],
      draft: null,
      userTurns: 0,
      template: 'business',
      palette: 'lime',
      variant: 0,
    };
  }

  function saveState() {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function setError(message = '') {
    errorBox.textContent = message;
    errorBox.hidden = !message;
  }

  function setBusy(value: boolean, generating = false) {
    busy = value;
    sendButton.disabled = value;
    generateButton.disabled = value;
    input.disabled = value;
    if (generating) {
      empty.hidden = true;
      preview.hidden = true;
      loading.hidden = false;
      stageNote.textContent = 'Формируем структуру и тексты';
    }
  }

  function addMessage(turn: Turn, persist = true) {
    const article = document.createElement('article');
    article.className = `builder-message builder-message--${turn.role}`;

    const avatar = document.createElement('div');
    avatar.className = 'builder-message__avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = turn.role === 'user' ? 'Я' : 'AI';

    const bubble = document.createElement('div');
    bubble.className = 'builder-message__bubble';
    const paragraph = document.createElement('p');
    paragraph.textContent = turn.content;
    bubble.append(paragraph);
    article.append(avatar, bubble);
    messages.append(article);
    messages.scrollTop = messages.scrollHeight;

    if (persist) {
      state.history.push(turn);
      state.history = state.history.slice(-10);
      if (turn.role === 'user') state.userTurns += 1;
      saveState();
    }
  }

  function updateGeneratePrompt(ready = false) {
    if (state.userTurns < 1 || state.draft) {
      generateRow.hidden = true;
      return;
    }
    generateRow.hidden = false;
    readyCopy.textContent =
      ready || state.userTurns >= 4
        ? 'Данных достаточно. Соберём первый вариант?'
        : 'Можно собрать первый вариант уже сейчас.';
  }

  async function postJson<T>(url: string, payload: unknown): Promise<T> {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify(payload),
    });
    const data = (await response.json()) as T & { error?: string };
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    return data;
  }

  async function chat(message: string) {
    if (busy) return;
    setError();
    const previousHistory = [...state.history];
    addMessage({ role: 'user', content: message });
    suggestions.hidden = true;

    if (state.draft) {
      await generate(message);
      return;
    }

    setBusy(true);
    try {
      const result = await postJson<{ answer: string; ready: boolean }>(
        '/api/site-builder/chat',
        { message, history: previousHistory },
      );
      addMessage({ role: 'assistant', content: result.answer });
      saveState();
      updateGeneratePrompt(result.ready);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось получить ответ. Попробуйте ещё раз.');
      updateGeneratePrompt(false);
    } finally {
      setBusy(false);
      input.focus();
    }
  }

  function setText(selector: string, value: string) {
    root?.querySelectorAll<HTMLElement>(selector).forEach((element) => {
      element.textContent = value;
    });
  }

  function renderDraft(draft: LandingDraft) {
    const site = root!.querySelector<HTMLElement>('.draft-site')!;
    site.dataset.draftTemplate = state.template;
    site.dataset.draftPalette = state.palette;
    setText('[data-draft-name]', draft.businessName);
    setText('[data-draft-domain]', `${draft.businessName.toLowerCase().replace(/[^а-яa-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'ваш-сайт'}.рф`);
    setText('[data-draft-headline]', draft.hero.headline);
    setText('[data-draft-subheadline]', draft.hero.subheadline);
    setText('[data-draft-cta]', draft.hero.cta);
    setText('[data-draft-about]', draft.about);
    setText('[data-draft-contact]', draft.contactPrompt);

    const benefits = root!.querySelector<HTMLElement>('[data-draft-benefits]')!;
    benefits.replaceChildren(
      ...draft.benefits.map((benefit) => {
        const item = document.createElement('li');
        item.textContent = benefit;
        return item;
      }),
    );

    const services = root!.querySelector<HTMLElement>('[data-draft-services]')!;
    services.replaceChildren(
      ...draft.services.map((service) => {
        const item = document.createElement('article');
        item.className = 'draft-service';
        const title = document.createElement('strong');
        title.textContent = service.title;
        const description = document.createElement('p');
        description.textContent = service.description;
        item.append(title, description);
        return item;
      }),
    );

    empty.hidden = true;
    loading.hidden = true;
    draftBrowser.hidden = false;
    preview.hidden = false;
    stylebar.hidden = false;
    stageNote.textContent = 'Можно попросить изменить текст или настроение';
    generateRow.hidden = true;
    updateStyleControls();
  }

  function updateStyleControls() {
    root!.querySelectorAll<HTMLButtonElement>('[data-builder-template]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.builderTemplate === state.template));
    });
    root!.querySelectorAll<HTMLButtonElement>('[data-builder-palette]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.builderPalette === state.palette));
    });
  }

  function applyDesign(template: BuilderTemplate, palette: BuilderPalette, persist = true) {
    state.template = template;
    state.palette = palette;
    const site = root!.querySelector<HTMLElement>('.draft-site')!;
    site.dataset.draftTemplate = template;
    site.dataset.draftPalette = palette;
    updateStyleControls();
    if (persist) saveState();
  }

  function showLeadFallback() {
    loading.hidden = true;
    empty.hidden = true;
    preview.hidden = false;
    draftBrowser.hidden = true;
    stageNote.textContent = 'Передадим вашу идею менеджеру';
  }

  async function generate(instruction = '') {
    if (busy || !state.history.some((turn) => turn.role === 'user')) return;
    setError();
    setBusy(true, true);
    try {
      const wasEditing = Boolean(state.draft);
      const result = await postJson<{ data: LandingDraft }>(
        '/api/site-builder/generate',
        {
          history: state.history,
          instruction,
          currentDraft: state.draft,
        },
      );
      state.draft = result.data;
      if (!wasEditing) {
        state.template = TEMPLATES.includes(result.data.template as BuilderTemplate)
          ? (result.data.template as BuilderTemplate)
          : 'business';
        state.palette = PALETTES.includes(
          (result.data.palette ?? result.data.theme) as BuilderPalette,
        )
          ? ((result.data.palette ?? result.data.theme) as BuilderPalette)
          : 'lime';
      }
      saveState();
      renderDraft(result.data);
      addMessage(
        {
          role: 'assistant',
          content: instruction
            ? 'Готово — обновил черновик. Можете попросить ещё одну правку или оставить контакт.'
            : 'Первый черновик готов. Посмотрите справа: текст и настроение можно изменить прямо здесь.',
        },
      );
    } catch (error) {
      setError(
        `${error instanceof Error ? error.message : 'Модели сейчас недоступны.'} Оставьте контакт — мы сохраним ваш бриф.`,
      );
      showLeadFallback();
    } finally {
      setBusy(false);
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) return;
    input.value = '';
    input.style.height = '';
    void chat(value);
  });

  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 112)}px`;
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  suggestions.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-builder-prompt]');
    if (!button) return;
    input.value = button.dataset.builderPrompt ?? '';
    form.requestSubmit();
  });

  generateButton.addEventListener('click', () => void generate());

  stylebar.addEventListener('click', (event) => {
    const templateButton = (event.target as HTMLElement).closest<HTMLButtonElement>(
      '[data-builder-template]',
    );
    if (templateButton) {
      applyDesign(templateButton.dataset.builderTemplate as BuilderTemplate, state.palette);
      return;
    }

    const paletteButton = (event.target as HTMLElement).closest<HTMLButtonElement>(
      '[data-builder-palette]',
    );
    if (paletteButton) {
      applyDesign(state.template, paletteButton.dataset.builderPalette as BuilderPalette);
      return;
    }

    if ((event.target as HTMLElement).closest('[data-builder-next-look]')) {
      state.variant += 1;
      const template = TEMPLATES[state.variant % TEMPLATES.length];
      const palette = PALETTES[(state.variant * 2) % PALETTES.length];
      applyDesign(template, palette);
    }
  });

  preview.addEventListener('click', (event) => {
    const trigger = (event.target as HTMLElement).closest<HTMLElement>('[data-preview-target]');
    if (!trigger) return;
    event.preventDefault();
    const targetId = trigger.dataset.previewTarget;
    const target = targetId ? root!.querySelector<HTMLElement>(`#${targetId}`) : null;
    const site = root!.querySelector<HTMLElement>('.draft-site')!;
    if (target) {
      site.scrollTo({
        top: Math.max(0, target.offsetTop - 8),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }
  });

  root.querySelector('[data-builder-reset]')?.addEventListener('click', () => {
    if (!window.confirm('Удалить текущую переписку и черновик?')) return;
    sessionStorage.removeItem(STORAGE_KEY);
    window.location.reload();
  });

  leadForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(leadForm);
    const submit = leadForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    submit.disabled = true;
    leadResult.textContent = 'Отправляем…';
    try {
      await submitContactForm({
        name: String(data.get('name') ?? ''),
        phone: String(data.get('phone') ?? ''),
        website: String(data.get('website') ?? ''),
        topic: 'website',
        source: '/create — AI-черновик',
        message: state.draft
          ? `Клиент собрал AI-черновик для «${state.draft.businessName}».`
          : 'Клиент оставил бриф в AI-конструкторе, но генерация не завершилась.',
        builderBrief: state.history,
        builderDraft: state.draft
          ? {
              ...state.draft,
              template: state.template,
              palette: state.palette,
              variant: state.variant,
            }
          : undefined,
      });
      leadResult.textContent = 'Заявка отправлена. Менеджер свяжется с вами в рабочее время.';
      leadForm.reset();
    } catch {
      leadResult.textContent = 'Не удалось отправить. Проверьте данные или попробуйте позже.';
      submit.disabled = false;
    }
  });

  if (state.history.length) {
    suggestions.hidden = true;
    state.history.forEach((turn) => addMessage(turn, false));
  }
  if (state.draft) renderDraft(state.draft);
  else updateGeneratePrompt(false);
}
