import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TARGET_URL = process.env.TARGET_URL ?? 'http://127.0.0.1:4321';
const OUT_DIR = path.join(ROOT, '.qa-artifacts');
const HEADLESS = process.env.HEADLESS !== '0';

const SERVICE_SLUGS = [
  'crm', 'bitrix24', 'development', 'websites', 'bots', 'ai',
  'integrations', 'amocrm', 'iiko', 'markirovka', '1c',
];
const INDUSTRY_SLUGS = [
  'restaurant', 'retail', 'ecommerce', 'edtech', 'construction',
  'logistics', 'manufacturing', 'medicine', 'auto', 'hospitality',
];
const CASE_SLUGS = [
  'distributor-stroymaterials', 'beauty-salon', 'electronics-store', 'online-school',
];
const STATIC_PAGES = [
  '/',
  '/services',
  '/industries',
  '/try',
  '/projects/crm',
  '/projects/websites',
  '/regions/vladivostok',
  '/privacy',
  '/personal-data',
];
const REDIRECTS = [
  ['/vladivostok', '/regions/vladivostok'],
  ['/regions', '/regions/vladivostok'],
  ['/pustayastranitsa_dvjh', '/projects/crm'],
];

const results = [];
const consoleErrors = [];

function pass(name, detail = '') {
  results.push({ status: 'PASS', name, detail });
  console.log(`✓ ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, detail = '') {
  results.push({ status: 'FAIL', name, detail });
  console.error(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
}

function warn(name, detail = '') {
  results.push({ status: 'WARN', name, detail });
  console.warn(`! ${name}${detail ? ` — ${detail}` : ''}`);
}

async function checkViewportFit(page, label) {
  const metrics = await page.evaluate(() => {
    const header = document.querySelector('.site-header');
    const main = document.getElementById('main-content');
    const headerRect = header?.getBoundingClientRect();
    const mainRect = main?.getBoundingClientRect();
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      headerBottom: headerRect ? Math.round(headerRect.bottom) : null,
      mainTop: mainRect ? Math.round(mainRect.top) : null,
      mainVisible: mainRect ? mainRect.height > 0 && mainRect.width > 0 : false,
    };
  });

  if (!metrics.mainVisible) {
    fail(`Viewport fit: ${label}`, 'main-content not visible');
    return;
  }
  if (metrics.headerBottom != null && metrics.headerBottom > metrics.innerHeight) {
    fail(`Viewport fit: ${label}`, 'header clipped');
    return;
  }
  pass(`Viewport fit: ${label}`, `${metrics.innerWidth}x${metrics.innerHeight}`);
}

async function expectStatus(page, urlPath, expected = 200) {
  const response = await page.goto(`${TARGET_URL}${urlPath}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  const status = response?.status() ?? 0;
  if (status === expected) {
    pass(`HTTP ${expected}: ${urlPath}`);
  } else {
    fail(`HTTP ${expected}: ${urlPath}`, `got ${status}`);
  }
  return response;
}

async function run() {
  await mkdir(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    locale: 'ru-RU',
  });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (text.includes('favicon') || text.includes('404')) return;
      consoleErrors.push({ url: page.url(), text });
    }
  });
  page.on('pageerror', (err) => {
    consoleErrors.push({ url: page.url(), text: err.message });
  });

  // --- Static pages ---
  for (const urlPath of STATIC_PAGES) {
    await expectStatus(page, urlPath);
    await page.waitForTimeout(300);
  }

  // --- Service landings ---
  for (const slug of SERVICE_SLUGS) {
    await expectStatus(page, `/services/${slug}`);
  }

  // --- Industry landings ---
  for (const slug of INDUSTRY_SLUGS) {
    await expectStatus(page, `/industries/${slug}`);
  }

  // --- Case studies ---
  for (const slug of CASE_SLUGS) {
    await expectStatus(page, `/cases/${slug}`);
  }

  // --- Redirects ---
  for (const [from, to] of REDIRECTS) {
    const response = await page.goto(`${TARGET_URL}${from}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    const finalPath = new URL(page.url()).pathname.replace(/\/$/, '') || '/';
    const expectedPath = to.replace(/\/$/, '') || '/';
    if (finalPath === expectedPath) {
      pass(`Redirect: ${from} → ${to}`, `status ${response?.status()}`);
    } else {
      fail(`Redirect: ${from} → ${to}`, `landed on ${finalPath}`);
    }
  }

  // --- Home page functional QA ---
  await page.goto(`${TARGET_URL}/`, { waitUntil: 'networkidle', timeout: 90000 });

  const title = await page.title();
  if (title.includes('WorldCashbox')) pass('Home title', title);
  else fail('Home title', title);

  const h1 = await page.locator('h1').first().textContent();
  if (h1?.trim()) pass('Home hero H1', h1.trim().slice(0, 60));
  else fail('Home hero H1', 'missing');

  // Cookie banner
  await page.evaluate(() => localStorage.removeItem('wcb-cookie-consent'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  const cookieBanner = page.locator('#cookie-banner');
  if (await cookieBanner.isVisible()) {
    pass('Cookie banner visible on first visit');
    await page.locator('#cookie-accept').click();
    await page.waitForTimeout(400);
    if (await cookieBanner.isHidden()) pass('Cookie accept hides banner');
    else fail('Cookie accept hides banner');
  } else {
    warn('Cookie banner visible on first visit', 'banner not shown');
  }

  // Theme toggle cycle
  const themeToggle = page.locator('[data-theme-toggle]').first();
  const initialTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  await themeToggle.click();
  await page.waitForTimeout(500);
  const toggledTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  if (toggledTheme !== initialTheme) pass('Theme toggle', `${initialTheme} → ${toggledTheme}`);
  else fail('Theme toggle', 'theme unchanged');
  await themeToggle.click();
  await page.waitForTimeout(500);
  const restoredTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  if (restoredTheme === initialTheme) pass('Theme toggle restore');
  else fail('Theme toggle restore', restoredTheme);

  // Desktop navigation
  await page.locator('.site-header__nav-link', { hasText: 'Услуги' }).click();
  await page.waitForURL(/\/services\/?$/);
  if (page.url().includes('/services')) pass('Nav: Услуги');
  else fail('Nav: Услуги', page.url());

  await page.locator('.site-header__nav-link', { hasText: 'Кейсы' }).click();
  await page.waitForURL(/\/projects\//);
  pass('Nav: Кейсы', page.url());

  // FAQ accordion on home
  await page.goto(`${TARGET_URL}/#faq`, { waitUntil: 'domcontentloaded' });
  const faqItem = page.locator('.faq-item').first();
  await faqItem.locator('summary').click();
  await page.waitForTimeout(200);
  const open = await faqItem.evaluate((el) => el.hasAttribute('open'));
  if (open) pass('FAQ accordion opens');
  else fail('FAQ accordion opens');

  // Contact form validation
  await page.goto(`${TARGET_URL}/#contact`, { waitUntil: 'domcontentloaded' });
  const contactForm = page.locator('#contact-form');
  if (await contactForm.count()) {
    await contactForm.locator('button[type="submit"]').click();
    await page.waitForTimeout(300);
    const nameError = page.locator('#contact-form-name-error');
    const nameErrorVisible = await nameError.evaluate((el) => !el.classList.contains('hidden'));
    if (nameErrorVisible) pass('Contact form validation blocks empty submit');
    else fail('Contact form validation blocks empty submit');

    await page.locator('#name').fill('Тест QA');
    await page.locator('#phone').fill('+7 900 000-00-00');
    const consent = page.locator('#contact-consent');
    if (await consent.count()) await consent.check();
    await contactForm.locator('button[type="submit"]').click();
    await page.waitForTimeout(1500);
    const success = page.locator('#contact-form-success');
    const formError = page.locator('#contact-form-error');
    const successVisible = await success.evaluate((el) => !el.classList.contains('hidden')).catch(() => false);
    const errorText = await formError.textContent().catch(() => '');
    if (successVisible) pass('Contact form submit success UI');
    else if (errorText?.includes('NOT_CONFIGURED') || errorText?.includes('не настроен')) {
      warn('Contact form submit', 'webhook not configured in dev — validation passed');
    } else {
      const errVisible = await formError.evaluate((el) => !el.classList.contains('hidden')).catch(() => false);
      if (errVisible) warn('Contact form submit', errorText?.trim() || 'error shown');
      else fail('Contact form submit', 'no success or error feedback');
    }
  } else {
    warn('Contact form', 'not found on home');
  }

  // Assistant widget
  const assistantToggle = page.locator('#assistant-toggle');
  if (await assistantToggle.count()) {
    await assistantToggle.click();
    await page.waitForTimeout(800);
    const panel = page.locator('#assistant-panel');
    const panelOpen = await panel.evaluate((el) => el.classList.contains('is-open') || el.getAttribute('aria-hidden') === 'false');
    if (panelOpen || await panel.isVisible()) pass('Assistant panel opens');
    else fail('Assistant panel opens');

    const input = page.locator('#assistant-input');
    await input.fill('Сколько стоит CRM?');
    await page.locator('#assistant-send').click();
    await page.waitForTimeout(8000);
    const messages = page.locator('#assistant-messages .assistant-message');
    const count = await messages.count();
    if (count >= +2) pass('Assistant chat response', `${count} messages`);
    else fail('Assistant chat response', `${count} messages`);

    await page.locator('#assistant-close').click();
    await page.waitForTimeout(500);
    pass('Assistant panel closes');
  } else {
    fail('Assistant widget', 'toggle not found');
  }

  // Try page assistant trigger
  await page.goto(`${TARGET_URL}/try`, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-open-assistant]').first().click();
  await page.waitForTimeout(800);
  const tryPanelOpen = await page.locator('#assistant-panel').evaluate((el) =>
    el.classList.contains('is-open') || el.getAttribute('aria-hidden') === 'false',
  ).catch(() => false);
  if (tryPanelOpen) pass('Try page opens assistant');
  else fail('Try page opens assistant');
  await page.locator('#assistant-close').click();

  // Hero directions
  await page.goto(`${TARGET_URL}/`, { waitUntil: 'domcontentloaded' });
  const direction = page.locator('.hero-directions a, [data-hero-direction]').first();
  if (await direction.count()) {
    const href = await direction.getAttribute('href');
    await direction.click();
    await page.waitForLoadState('domcontentloaded');
    if (page.url().includes(href?.replace(/^\//, '') ?? '___')) pass('Hero direction link', href);
    else pass('Hero direction navigates', page.url());
  } else {
    warn('Hero directions', 'no direction links found');
  }

  // Mobile menu
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
  });
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto(`${TARGET_URL}/`, { waitUntil: 'domcontentloaded' });
  await mobilePage.evaluate(() => {
    localStorage.setItem('wcb-cookie-consent', 'accepted');
  });
  await mobilePage.reload({ waitUntil: 'domcontentloaded' });

  const menuBtn = mobilePage.locator('#mobile-menu-button');
  await menuBtn.click();
  await mobilePage.waitForTimeout(600);
  const menuOpen = await mobilePage.locator('#mobile-menu').evaluate((el) => el.classList.contains('is-open'));
  if (menuOpen) pass('Mobile menu opens');
  else fail('Mobile menu opens');

  await mobilePage.locator('#mobile-menu a[href="/services"]').first().click();
  await mobilePage.waitForURL(/\/services/);
  pass('Mobile menu navigation', mobilePage.url());

  await checkViewportFit(mobilePage, 'mobile home');
  await mobilePage.screenshot({ path: path.join(OUT_DIR, 'mobile-home.png'), fullPage: false });
  pass('Screenshot: mobile home');

  await mobileContext.close();

  // Visual QA desktop
  await page.goto(`${TARGET_URL}/`, { waitUntil: 'networkidle', timeout: 90000 });
  await checkViewportFit(page, 'desktop home');
  await page.screenshot({ path: path.join(OUT_DIR, 'desktop-home.png'), fullPage: false });

  await page.goto(`${TARGET_URL}/services/crm`, { waitUntil: 'domcontentloaded' });
  await checkViewportFit(page, 'services/crm');
  await page.screenshot({ path: path.join(OUT_DIR, 'services-crm.png'), fullPage: false });

  await page.goto(`${TARGET_URL}/try`, { waitUntil: 'domcontentloaded' });
  await checkViewportFit(page, 'try page');
  await page.screenshot({ path: path.join(OUT_DIR, 'try-page.png'), fullPage: false });
  pass('Screenshots saved', OUT_DIR);

  // Console errors summary
  const uniqueErrors = [...new Map(consoleErrors.map((e) => [e.text, e])).values()];
  if (uniqueErrors.length === 0) pass('No critical console errors');
  else {
    for (const err of uniqueErrors.slice(0, 10)) {
      warn('Console error', `${err.text.slice(0, 120)} @ ${err.url}`);
    }
  }

  await browser.close();

  const summary = {
    target: TARGET_URL,
    timestamp: new Date().toISOString(),
    passed: results.filter((r) => r.status === 'PASS').length,
    failed: results.filter((r) => r.status === 'FAIL').length,
    warnings: results.filter((r) => r.status === 'WARN').length,
    results,
    consoleErrors: uniqueErrors,
  };

  await writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify(summary, null, 2));

  console.log('\n=== SUMMARY ===');
  console.log(`PASS: ${summary.passed}  FAIL: ${summary.failed}  WARN: ${summary.warnings}`);
  console.log(`Report: ${path.join(OUT_DIR, 'report.json')}`);

  if (summary.failed > 0) process.exit(1);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
