type SlotDraft = {
  businessName: string;
  city: string;
  highlight?: string;
  hero: { headline: string; subheadline: string; cta: string };
  services: Array<{ title: string; description: string }>;
  about: string;
  contactPrompt: string;
};

const root = document.querySelector<HTMLElement>('[data-site-builder]');
const KEY = 'wcb-wizard-idempotency';

if (root) {
  const form = root.querySelector<HTMLFormElement>('[data-wizard-form]')!;
  const errorBox = root.querySelector<HTMLElement>('[data-builder-error]')!;
  const empty = root.querySelector<HTMLElement>('[data-builder-empty]')!;
  const loading = root.querySelector<HTMLElement>('[data-builder-loading]')!;
  const preview = root.querySelector<HTMLElement>('[data-builder-preview]')!;
  const frame = root.querySelector<HTMLElement>('.draft-frame')!;
  const lead = root.querySelector<HTMLFormElement>('[data-builder-lead]')!;
  const leadResult = root.querySelector<HTMLElement>('[data-builder-lead-result]')!;
  const shareButton = root.querySelector<HTMLButtonElement>('[data-builder-share]')!;
  const timer = root.querySelector<HTMLElement>('[data-builder-timer]')!;
  let sessionId = '';
  let expiresAt = 0;
  let hasContact = false;
  let lastFailed = false;

  function setError(message = '') {
    errorBox.hidden = !message;
    errorBox.textContent = message;
  }

  function render(draft: SlotDraft) {
    const text = (selector: string, value: string) => {
      const node = root!.querySelector<HTMLElement>(selector);
      if (node) node.textContent = value;
    };
    text('[data-draft-name]', draft.businessName);
    root.querySelectorAll<HTMLElement>('[data-draft-city]').forEach((node) => {
      node.textContent = draft.city;
    });
    text('[data-draft-headline]', draft.hero.headline);
    text('[data-draft-subheadline]', draft.hero.subheadline);
    text('[data-draft-about]', draft.about);
    text('[data-draft-contact]', draft.contactPrompt);
    const highlight = root.querySelector<HTMLElement>('[data-draft-highlight]');
    const highlightWrap = root.querySelector<HTMLElement>('[data-draft-highlight-wrap]');
    if (highlight) highlight.textContent = draft.highlight ?? '';
    if (highlightWrap) highlightWrap.hidden = !draft.highlight;
    root.querySelectorAll<HTMLElement>('[data-draft-cta]').forEach((node) => {
      node.textContent = draft.hero.cta;
    });
    const services = root.querySelector<HTMLElement>('[data-draft-services]')!;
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
    preview.hidden = false;
    lead.hidden = false;
  }

  function tick() {
    if (!expiresAt) return;
    const left = expiresAt - Date.now();
    frame.classList.toggle('is-blurred', left <= 0 && !hasContact);
    if (hasContact) {
      timer.textContent = 'Контакт сохранён. Черновик можно смотреть дальше и отправить ссылку.';
      return;
    }
    if (left <= 0) {
      timer.textContent = 'Время просмотра вышло. Оставьте контакт, и черновик снова станет чётким.';
      return;
    }
    const minutes = Math.floor(left / 60000);
    const seconds = Math.floor((left % 60000) / 1000);
    timer.textContent = `Без контакта черновик открыт ещё ${minutes}:${String(seconds).padStart(2, '0')}.`;
  }

  async function post(url: string, payload: unknown) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.code || 'BUILDER_FAILED');
    return data;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError();
    const data = new FormData(form);
    empty.hidden = true;
    loading.hidden = false;
    const idempotencyKey = localStorage.getItem(KEY) ?? crypto.randomUUID();
    localStorage.setItem(KEY, idempotencyKey);
    try {
      const result = sessionId && lastFailed
        ? await post(`/api/site-builder/sessions/${sessionId}/retry-generate`, {})
        : await post('/api/site-builder/sessions', {
            idempotencyKey,
            turnstileToken: '',
            brief: {
              siteType: 'landing_services',
              niche: String(data.get('niche') ?? ''),
              city: String(data.get('city') ?? ''),
              offerings: String(data.get('offerings') ?? ''),
              prompt: String(data.get('prompt') ?? ''),
              companyName: String(data.get('companyName') ?? ''),
            },
          });
      sessionId = result.sessionId;
      if (result.generationStatus !== 'ready') {
        lastFailed = true;
        loading.hidden = true;
        empty.hidden = false;
        setError('Черновик не собрался. Заявка уже записана, можно нажать «Собрать» ещё раз.');
        return;
      }
      lastFailed = false;
      const demo = await fetch(`/api/site-builder/sessions/${sessionId}/demo`).then((response) => response.json());
      expiresAt = new Date(demo.expiresAt).getTime();
      render(demo.draft);
      tick();
    } catch {
      loading.hidden = true;
      empty.hidden = false;
      setError('Не получилось собрать черновик. Попробуйте ещё раз.');
    }
  });

  lead.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!sessionId) return;
    const data = new FormData(lead);
    try {
      await post(`/api/site-builder/sessions/${sessionId}/contact`, {
        channel: String(data.get('channel') ?? ''),
        value: String(data.get('value') ?? ''),
      });
      hasContact = true;
      expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
      shareButton.hidden = false;
      leadResult.textContent = 'Контакт сохранён.';
      tick();
    } catch {
      leadResult.textContent = 'Не удалось сохранить контакт.';
    }
  });

  shareButton.addEventListener('click', async () => {
    try {
      const shared = await post(`/api/site-builder/sessions/${sessionId}/share`, {});
      leadResult.textContent = shared.shareUrl;
    } catch {
      leadResult.textContent = 'Ссылка появится после контакта.';
    }
  });

  window.setInterval(tick, 1000);
}
