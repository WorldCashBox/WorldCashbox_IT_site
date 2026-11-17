import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { dispatchWizard } from '../assistant-server/prompt-wizard.mjs';

// Exercise the shipped browser script against the real API dispatcher, without
// model calls, persistent test leads, or outbound email.
const base = process.env.QA_BASE_URL || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ headless: true, channel: process.env.QA_BROWSER_CHANNEL || 'chrome' });
const results = [];
try {
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => {
      if (response.url().includes('/_astro/') && response.status() >= 400) errors.push(`Asset ${response.status()}: ${response.url()}`);
    });
    const store = new Map();
    let generations = 0;
    let fail = false;
    await page.route('**/api/site-builder/**', async (route) => {
      const request = route.request();
      const result = await dispatchWizard({
        method: request.method(), pathname: new URL(request.url()).pathname,
        body: request.postDataJSON(), store, now: new Date(), turnstileOk: true,
        complete: async (messages) => {
          generations += 1;
          if (fail) throw new Error('QA model unavailable');
          const { user_brief: brief } = JSON.parse(messages[1].content);
          return {
            businessName: brief.companyName || brief.niche, city: brief.city,
            hero: { headline: brief.niche, subheadline: brief.prompt, cta: 'Записаться' },
            services: [{ title: brief.offerings, description: brief.offerings }],
            about: brief.prompt, contactPrompt: 'Напишите нам',
          };
        },
      });
      await route.fulfill({ status: result.status, json: result.payload });
    });
    const fill = (name, value) => page.locator(`[data-wizard-form] [name="${name}"]`).fill(value);
    const submit = () => page.locator('[data-wizard-submit]').click();
    const ready = async (name) => {
      await page.waitForFunction((expected) => {
        const preview = document.querySelector('[data-builder-preview]');
        return !preview.hidden && document.querySelector('[data-draft-name]').textContent === expected
          && !document.querySelector('[data-wizard-submit]').disabled;
      }, name);
    };
    await page.goto(`${base}/create`);
    await page.locator('#cookie-decline').click().catch(() => {});
    await fill('niche', 'Кофейня');
    await fill('city', 'Пермь');
    await fill('offerings', 'Кофе и десерты');
    await fill('prompt', 'Светлая страница для гостей');
    await fill('companyName', 'Тест кофе');
    // Unsubmitted input survives refresh as well.
    await page.reload();
    assert.equal(await page.locator('[name="companyName"]').inputValue(), 'Тест кофе');
    await submit();
    await ready('Тест кофе');
    assert.equal(await page.locator('#builder-preview-title').evaluate((el) => el === document.activeElement), true);
    const headingTop = await page.locator('#builder-preview-title').evaluate((el) => el.getBoundingClientRect().top);
    assert.ok(headingTop >= 70 && headingTop < 250, 'result heading must appear below the fixed header');
    assert.match(await page.locator('[data-builder-announcement]').textContent(), /готов/);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => document.documentElement.dataset.theme = value, theme);
      const check = await page.evaluate(() => {
        const lum = (rgb) => rgb.map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; })
          .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
        const style = getComputedStyle(document.querySelector('[data-wizard-submit]'));
        const parse = (value) => value.match(/[\d.]+/g).slice(0, 3).map(Number);
        const a = lum(parse(style.color)), b = lum(parse(style.backgroundColor));
        return { contrast: (Math.max(a,b)+.05)/(Math.min(a,b)+.05),
          sizes: [...document.querySelectorAll('[data-builder-stylebar] button,[data-builder-stylebar] select')].map(el => {
            const box = el.getBoundingClientRect(); return [box.width, box.height];
          }), grid: getComputedStyle(document.querySelector('.builder-workspace')).backgroundImage };
      });
      assert.ok(check.contrast >= 4.5);
      assert.ok(check.sizes.every(([w,h]) => w >= 44 && h >= 44));
      assert.equal(check.grid, 'none');
    }
    await page.evaluate(() => document.documentElement.dataset.theme = 'light');
    const firstId = [...store.keys()][0];
    const initialGenerations = generations;
    const backgrounds = new Set();
    for (const template of ['business', 'tech', 'premium']) {
      await page.locator('[data-builder-template-select]').selectOption(template);
      for (const palette of ['lime', 'ocean', 'amber', 'violet', 'graphite']) {
        await page.locator('[data-builder-palette-select]').selectOption(palette);
        assert.equal(await page.locator('.draft-site').getAttribute('data-draft-template'), template);
        backgrounds.add(await page.locator('.draft-site').evaluate((el) => getComputedStyle(el).backgroundColor));
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      }
    }
    assert.equal(backgrounds.size, 5, 'palettes must visibly change the canvas');
    assert.equal(generations, initialGenerations, 'style changes must not call the model');
    await page.locator('[data-builder-next-look]').click();
    assert.equal(await page.locator('.draft-site').getAttribute('data-draft-template'), 'business');
    await page.locator('[data-builder-template-select]').selectOption('premium');
    await page.locator('[data-builder-palette-select]').selectOption('violet');
    await page.reload();
    await ready('Тест кофе');
    assert.equal(await page.locator('.draft-site').getAttribute('data-draft-template'), 'premium');
    if (width > 980) {
      await page.evaluate(async () => {
        await document.fonts.ready;
        window.scrollTo({ top: 0, behavior: 'instant' });
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const layout = await page.evaluate(() => {
        const rect = (s) => document.querySelector(s).getBoundingClientRect();
        const frame = document.querySelector('[data-builder-preview]');
        return { leftTop: rect('.builder-chat').top, rightTop: rect('.builder-stage').top,
          leftTitle: rect('#builder-chat-title').top, rightTitle: rect('#builder-preview-title').top,
          leftHeight: rect('.builder-chat').height, rightHeight: rect('.builder-stage').height,
          canScroll: frame.scrollHeight > frame.clientHeight,
          leadBelow: rect('[data-builder-lead]').top >= rect('.builder-workspace').bottom };
      });
      assert.ok(Math.abs(layout.leftTop - layout.rightTop) < 2);
      assert.ok(Math.abs(layout.leftTitle - layout.rightTitle) < 2);
      assert.ok(layout.rightHeight > layout.leftHeight);
      assert.equal(layout.canScroll, false);
      assert.equal(layout.leadBelow, true);
      await page.evaluate(() => window.scrollTo({ top: document.querySelector('.builder-workspace').getBoundingClientRect().top + scrollY + 300, behavior: 'instant' }));
      const formTop = await page.locator('.builder-chat').evaluate(el => el.getBoundingClientRect().top);
      await page.evaluate(() => window.scrollBy({ top: 150, behavior: 'instant' }));
      const followingTop = await page.locator('.builder-chat').evaluate(el => el.getBoundingClientRect().top);
      assert.ok(Math.abs(followingTop - formTop) < 2, 'questionnaire should follow page scrolling');
      assert.ok(followingTop >= 70 && followingTop < 150);
    }
    assert.equal(await page.locator('.draft-site').getAttribute('data-draft-palette'), 'violet');
    if (process.env.BB_THREAD_STORAGE) await page.screenshot({ path: `${process.env.BB_THREAD_STORAGE}/preview-${width}.png`, fullPage: true });
    const originalExpiry = store.get(firstId).expiresAt;
    await submit();
    await ready('Тест кофе');
    assert.equal(generations, 1, 'unchanged submission must not generate duplicates');
    await fill('niche', 'Пекарня');
    await fill('companyName', 'Тест хлеб');
    await fill('offerings', 'Хлеб и булочки');
    await submit();
    await ready('Тест хлеб');
    assert.equal(store.size, 2);
    assert.equal(generations, 2);
    const currentId = [...store.keys()][1];
    const expiry = store.get(currentId).expiresAt;
    await page.reload();
    await ready('Тест хлеб');
    assert.equal(await page.locator('[name="niche"]').inputValue(), 'Пекарня');
    assert.equal(store.get(currentId).expiresAt, expiry, 'reload must not extend the guest timer');
    assert.equal(store.get(firstId).expiresAt, originalExpiry);
    assert.equal(generations, 2);
    // Preserve unsent edits independently from the last generated draft.
    await fill('companyName', 'Будущее название');
    await page.reload();
    await ready('Тест хлеб');
    assert.equal(await page.locator('[name="companyName"]').inputValue(), 'Будущее название');
    store.get(currentId).expiresAt = new Date(Date.now() - 1000).toISOString();
    await page.reload();
    await ready('Тест хлеб');
    assert.equal(await page.locator('.draft-frame').evaluate((el) => el.classList.contains('is-blurred')), true);
    // Contact is handled by the dispatcher only: no mail transport is invoked.
    await page.locator('[data-builder-lead] [name="channel"]').selectOption('telegram');
    await page.locator('[data-builder-lead] [name="value"]').fill('@qa_example');
    await page.locator('[data-builder-lead] button[type="submit"]').click();
    await page.locator('[data-builder-share]').waitFor({ state: 'visible' });
    await page.reload();
    await ready('Тест хлеб');
    assert.equal(await page.locator('[data-builder-share]').isVisible(), true);
    assert.equal(await page.locator('[data-builder-lead] [name="value"]').inputValue(), '@qa_example');
    assert.equal(await page.locator('.draft-frame').evaluate((el) => el.classList.contains('is-blurred')), false);
    await page.locator('[data-builder-share]').click();
    const sharedLink = page.locator('[data-builder-lead-result] a');
    await sharedLink.waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const sharedUrl = new URL(await sharedLink.getAttribute('href'));
    const guest = await context.newPage();
    // Context routing also applies to new tabs; page routing does not. Forward
    // share reads explicitly to the same store without exposing session APIs.
    const guestRequests = [];
    await guest.route('**/api/site-builder/**', async (route) => {
      guestRequests.push(route.request().url());
      const response = await dispatchWizard({ method: 'GET', pathname: new URL(route.request().url()).pathname,
        store, now: new Date() });
      await route.fulfill({ status: response.status, json: response.payload });
    });
    const ownerState = await page.evaluate(() => localStorage.getItem('wcb-wizard-state-v1'));
    await guest.goto(`${base}/create${sharedUrl.search}`);
    await guest.locator('[data-builder-preview]').waitFor({ state: 'visible' });
    assert.equal(await guest.locator('[data-draft-name]').textContent(), 'Тест хлеб');
    assert.equal(await guest.locator('.draft-site').getAttribute('data-draft-template'), 'premium');
    assert.equal(await guest.locator('.draft-site').getAttribute('data-draft-palette'), 'violet');
    assert.equal(await guest.locator('[data-builder-lead]').isVisible(), false);
    assert.equal(await guest.locator('[data-draft-cta]:visible').count(), 0);
    assert.equal(await guest.locator('[data-wizard-form]').isVisible(), false);
    assert.equal(guestRequests.every((url) => url.includes('/share/')), true);
    assert.equal(await guest.evaluate(() => localStorage.getItem('wcb-wizard-state-v1')), ownerState);
    await guest.reload();
    await guest.locator('[data-builder-preview]').waitFor({ state: 'visible' });
    store.get(currentId).expiresAt = new Date(Date.now() - 1000).toISOString();
    await guest.reload();
    await guest.locator('[data-builder-error]').waitFor({ state: 'visible' });
    assert.match(await guest.locator('[data-builder-error]').textContent(), /истёк/);
    await guest.goto(`${base}/create?draft=missing`);
    await guest.locator('[data-builder-error]').waitFor({ state: 'visible' });
    assert.match(await guest.locator('[data-builder-error]').textContent(), /не найден/);
    await guest.close();
    // A failed generation can be retried, even after a refresh, with one lead.
    fail = true;
    await submit();
    await page.locator('[data-builder-error]').waitFor({ state: 'visible' });
    assert.equal(store.size, 3);
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('[data-wizard-submit]').disabled);
    fail = false;
    await submit();
    await ready('Будущее название');
    assert.equal(store.size, 3, 'retry should reuse the failed lead');
    assert.equal(await page.locator('[data-builder-share]').isVisible(), false, 'contact belongs to its session');
    fail = true;
    await fill('companyName', 'Сбой');
    await submit();
    await page.locator('[data-builder-error]').waitFor({ state: 'visible' });
    fail = false;
    await fill('companyName', 'Новая анкета');
    await submit();
    await ready('Новая анкета');
    assert.equal(store.size, 5, 'changed failed brief should create a fresh session');
    // A server-side session removed since the last visit must not trap the user.
    store.clear();
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('[data-wizard-submit]').disabled);
    assert.equal(await page.locator('[name="companyName"]').inputValue(), 'Новая анкета');
    await submit();
    await ready('Новая анкета');
    assert.equal(store.size, 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(errors, []);
    results.push({ name: `Wizard session regressions (${width}px)`, status: 'passed' });
    await context.close();
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
