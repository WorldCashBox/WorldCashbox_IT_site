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
const KEY = 'wcb-wizard-state-v1';
const fields = ['niche', 'city', 'offerings', 'prompt', 'companyName'] as const;
type Brief = Record<typeof fields[number], string> & { siteType: string };
type Design = { template: string; palette: string };
const templates = ['business', 'tech', 'premium'];
const palettes = ['lime', 'ocean', 'amber', 'violet', 'graphite'];
type SavedState = { fields: Brief; design?: Design; attempt?: { key: string; brief: Brief; sessionId: string } };
type SessionView = {
  generationStatus: string;
  draft: SlotDraft;
  expiresAt: string;
  requiresContactForShare: boolean;
  lead?: { contact?: { channel: string; value: string } };
};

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
  const submit = form.querySelector<HTMLButtonElement>('[data-wizard-submit]')!;
  let attempt: SavedState['attempt'];
  let busy = false;
  let sessionId = '';
  let expiresAt = 0;
  let hasContact = false;
  let lastFailed = false;
  let sharedView = false;
  let design: Design = { template: 'business', palette: 'lime' };
  const stylebar = root.querySelector<HTMLElement>('[data-builder-stylebar]')!;
  const announcement = root.querySelector<HTMLElement>('[data-builder-announcement]')!;

  function applyDesign(value: Partial<Design>) {
    design = {
      template: templates.includes(value.template ?? '') ? value.template! : 'business',
      palette: palettes.includes(value.palette ?? '') ? value.palette! : 'lime',
    };
    const site = root!.querySelector<HTMLElement>('.draft-site')!;
    site.dataset.draftTemplate = design.template;
    site.dataset.draftPalette = design.palette;
    stylebar.querySelector<HTMLSelectElement>('[data-builder-template-select]')!.value = design.template;
    stylebar.querySelector<HTMLSelectElement>('[data-builder-palette-select]')!.value = design.palette;
  }

  stylebar.addEventListener('change', () => {
    applyDesign({ template: stylebar.querySelector<HTMLSelectElement>('[data-builder-template-select]')!.value,
      palette: stylebar.querySelector<HTMLSelectElement>('[data-builder-palette-select]')!.value });
    persist();
    leadResult.replaceChildren();
  });

  stylebar.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.dataset.builderTemplate) applyDesign({ ...design, template: button.dataset.builderTemplate });
    else if (button.dataset.builderPalette) applyDesign({ ...design, palette: button.dataset.builderPalette });
    else if (button.hasAttribute('data-builder-next-look')) {
      applyDesign({ template: templates[(templates.indexOf(design.template) + 1) % templates.length],
        palette: palettes[(palettes.indexOf(design.palette) + 1) % palettes.length] });
    }
    persist();
    leadResult.replaceChildren();
  });

  preview.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest('[data-draft-cta]');
    if (!button) return;
    const target = button.closest('.draft-visit') && !sharedView ? lead : root!.querySelector('#draft-contact');
    target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
  });

  function readBrief(): Brief {
    const data = new FormData(form);
    return { siteType: 'landing_services', ...Object.fromEntries(fields.map((name) => [name, String(data.get(name) ?? '')])) } as Brief;
  }

  function persist() {
    if (sharedView) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ fields: readBrief(), attempt, design }));
    } catch {
      // Storage can be unavailable; generation still works in this tab.
    }
  }

  function setBusy(value: boolean) {
    busy = value;
    submit.disabled = value;
    form.setAttribute('aria-busy', String(value));
  }

  function showSession(demo: SessionView) {
    hasContact = !demo.requiresContactForShare;
    expiresAt = new Date(demo.expiresAt).getTime();
    shareButton.hidden = !hasContact;
    if (demo.lead?.contact) {
      (lead.elements.namedItem('channel') as HTMLSelectElement).value = demo.lead.contact.channel;
      (lead.elements.namedItem('value') as HTMLInputElement).value = demo.lead.contact.value;
    } else {
      lead.reset();
    }
    leadResult.textContent = '';
    render(demo.draft);
    tick();
  }

  async function getSession(id: string): Promise<SessionView> {
    const response = await fetch(`/api/site-builder/sessions/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }

  function setError(message = '') {
    if (message) announcement.textContent = '';
    errorBox.hidden = !message;
    errorBox.textContent = message;
  }

  function render(draft: SlotDraft) {
    applyDesign(design);
    stylebar.hidden = sharedView;
    root!.querySelector<HTMLElement>('[data-builder-stage-note]')!.textContent = sharedView ? 'Просмотр по ссылке' : 'Выберите оформление черновика';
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
      node.hidden = sharedView;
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
    preview.scrollTop = 0;
    lead.hidden = false;
  }

  function tick() {
    if (!expiresAt) return;
    const left = expiresAt - Date.now();
    if (sharedView) {
      if (left <= 0) {
        preview.hidden = true;
        setError('Срок действия ссылки истёк. Попросите владельца продлить просмотр и отправить ссылку снова.');
      }
      return;
    }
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
    if (busy) return;
    setBusy(true);
    announcement.textContent = 'Собираем черновик.';
    setError();
    const brief = readBrief();
    const sameBrief = attempt && JSON.stringify(attempt.brief) === JSON.stringify(brief);
    if (!sameBrief) {
      attempt = { key: crypto.randomUUID(), brief, sessionId: '' };
      lastFailed = false;
    }
    persist();
    empty.hidden = true;
    loading.hidden = false;
    preview.hidden = true;
    stylebar.hidden = true;
    lead.hidden = true;
    try {
      const result = attempt!.sessionId && lastFailed
        ? await post(`/api/site-builder/sessions/${attempt!.sessionId}/retry-generate`, {})
        : await post('/api/site-builder/sessions', {
            idempotencyKey: attempt!.key,
            turnstileToken: '',
            brief,
          });
      sessionId = result.sessionId;
      attempt!.sessionId = sessionId;
      persist();
      if (result.generationStatus !== 'ready') {
        lastFailed = result.generationStatus === 'failed';
        loading.hidden = true;
        empty.hidden = false;
        setError('Черновик не собрался. Заявка уже записана, можно нажать «Собрать» ещё раз.');
        return;
      }
      lastFailed = false;
      showSession(await getSession(sessionId));
      announcement.textContent = 'Черновик готов. Выберите оформление.';
      const heading = root.querySelector<HTMLElement>('#builder-preview-title')!;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ behavior: 'instant', block: 'start' });
    } catch {
      loading.hidden = true;
      empty.hidden = false;
      setError('Не получилось собрать черновик. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  });

  form.addEventListener('input', persist);

  async function restore() {
    try {
      const saved: SavedState | null = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (!saved?.fields || fields.some((name) => typeof saved.fields[name] !== 'string')) return;
      applyDesign(saved.design ?? {});
      for (const name of fields) {
        (form.elements.namedItem(name) as HTMLInputElement).value = saved.fields[name];
      }
      if (saved.attempt?.key && saved.attempt.brief && typeof saved.attempt.sessionId === 'string') {
        attempt = saved.attempt;
      }
    } catch {
      return;
    }
    if (!attempt?.sessionId) return;
    setBusy(true);
    empty.hidden = true;
    loading.hidden = false;
    try {
      const demo = await getSession(attempt.sessionId);
      sessionId = attempt.sessionId;
      lastFailed = demo.generationStatus === 'failed';
      if (demo.generationStatus === 'ready' && demo.draft) showSession(demo);
      else empty.hidden = false;
    } catch (error) {
      if (error instanceof Error && error.message === '404') {
        attempt = undefined;
        persist();
      }
      empty.hidden = false;
    } finally {
      loading.hidden = true;
      setBusy(false);
    }
  }

  const channelSelect = lead.elements.namedItem('channel') as HTMLSelectElement;
  const replyField = lead.elements.namedItem('replyContact') as HTMLInputElement;
  channelSelect.addEventListener('change', () => {
    const needsReplyContact = !['phone', 'email'].includes(channelSelect.value);
    lead.querySelector<HTMLElement>('[data-builder-reply-contact]')!.hidden = !needsReplyContact;
    replyField.required = needsReplyContact;
    const valueField = lead.elements.namedItem('value') as HTMLInputElement;
    valueField.placeholder = channelSelect.value === 'phone' ? '+7 900 000-00-00' : channelSelect.value === 'email' ? 'you@example.com' : 'Ник или ссылка на профиль';
  });

  lead.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!sessionId) return;
    const data = new FormData(lead);
    try {
      await post(`/api/site-builder/sessions/${sessionId}/contact`, {
        channel: String(data.get('channel') ?? ''),
        value: String(data.get('value') ?? ''),
        replyContact: replyField.required ? replyField.value.trim() : '',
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
    shareButton.disabled = true;
    try {
      const shared = await post(`/api/site-builder/sessions/${sessionId}/share`, {});
      const url = new URL(shared.shareUrl);
      url.searchParams.set('template', design.template);
      url.searchParams.set('palette', design.palette);
      shared.shareUrl = url.href;
      const link = document.createElement('a');
      link.href = shared.shareUrl;
      link.textContent = shared.shareUrl;
      link.style.overflowWrap = 'anywhere';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'Копировать ссылку';
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(shared.shareUrl);
          copy.textContent = 'Ссылка скопирована';
        } catch {
          copy.textContent = 'Скопируйте ссылку выше';
        }
      });
      leadResult.replaceChildren(link, document.createTextNode(' '), copy);
    } catch {
      leadResult.textContent = 'Ссылка появится после контакта.';
    } finally {
      shareButton.disabled = false;
    }
  });

  async function openShared(slug: string) {
    sharedView = true;
    const params = new URLSearchParams(location.search);
    applyDesign({ template: params.get('template') ?? undefined, palette: params.get('palette') ?? undefined });
    form.hidden = true;
    root!.querySelector('#builder-chat-title')!.textContent = 'Общий черновик';
    const note = root!.querySelector<HTMLElement>('[data-builder-stage-note]')!;
    note.textContent = 'Просмотр по ссылке';
    const own = document.createElement('a');
    own.href = '/create';
    own.textContent = 'Собрать свой черновик';
    form.before(own);
    empty.hidden = true;
    loading.hidden = false;
    try {
      const response = await fetch(`/api/site-builder/share/${encodeURIComponent(slug)}`);
      if (!response.ok) throw new Error(String(response.status));
      const demo = await response.json();
      expiresAt = new Date(demo.expiresAt).getTime();
      render(demo.draft);
      lead.hidden = true;
      tick();
    } catch (error) {
      setError(error instanceof Error && error.message === '410'
        ? 'Срок действия ссылки истёк. Попросите владельца продлить просмотр и отправить ссылку снова.'
        : error instanceof Error && error.message === '404'
          ? 'Черновик по этой ссылке не найден. Проверьте ссылку у отправителя.'
          : 'Не удалось открыть черновик. Обновите страницу, чтобы попробовать снова.');
    } finally {
      loading.hidden = true;
    }
  }

  window.setInterval(tick, 1000);
  const sharedSlug = new URLSearchParams(location.search).get('draft');
  if (sharedSlug !== null) void openShared(sharedSlug);
  else void restore();
}
