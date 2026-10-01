import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const baseUrl = process.env.QA_BASE_URL || 'http://localhost:4321';
const outputDir = path.resolve('.impeccable/review');
await fs.mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await desktop.newPage();
  const errors = [];
  let builderRequests = 0;
  page.on('request', (request) => {
    if (request.url().includes('/api/site-builder/')) builderRequests += 1;
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const homeAcceptCookies = page.getByRole('button', { name: 'Принять' });
  if (await homeAcceptCookies.isVisible().catch(() => false)) await homeAcceptCookies.click();
  const builderCta = page.getByRole('link', { name: /Создать свой сайт/ });
  if (!(await builderCta.isVisible())) throw new Error('Hero builder CTA is not visible');
  await page.screenshot({ path: path.join(outputDir, 'home-cta.png'), fullPage: false });
  await builderCta.click();
  await page.waitForURL('**/create');
  const acceptCookies = page.getByRole('button', { name: 'Принять' });
  if (await acceptCookies.isVisible().catch(() => false)) await acceptCookies.click();
  await page.getByRole('button', { name: 'Стоматология' }).click();
  await page.getByText('Собрать черновик').waitFor({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Собрать черновик' }).click();
  await page.getByText('Хотите превратить его в рабочий сайт?').waitFor({ timeout: 90_000 });

  const requestsAfterGeneration = builderRequests;
  await page.getByRole('button', { name: 'Деловой' }).click();
  await page.getByRole('button', { name: 'Лайм' }).click();
  await page.screenshot({ path: path.join(outputDir, 'template-business.png'), fullPage: true });

  await page.getByRole('button', { name: 'Технологичный' }).click();
  await page.getByRole('button', { name: 'Фиолетовый, тёмный' }).click();
  await page.screenshot({ path: path.join(outputDir, 'template-tech.png'), fullPage: true });

  await page.getByRole('button', { name: 'Премиальный' }).click();
  await page.getByRole('button', { name: 'Янтарь' }).click();
  await page.screenshot({ path: path.join(outputDir, 'desktop.png'), fullPage: true });
  if (builderRequests !== requestsAfterGeneration) {
    throw new Error('Template or palette switching made an AI request');
  }

  const draftSite = page.locator('.draft-site');
  await page.locator('[data-preview-target="draft-services"]').first().click();
  await page.waitForTimeout(500);
  if ((await draftSite.evaluate((element) => element.scrollTop)) <= 0) {
    throw new Error('Preview anchor navigation did not scroll');
  }

  const headline = await page.locator('[data-draft-headline]').textContent();
  await page.reload({ waitUntil: 'networkidle' });
  const restoredHeadline = await page.locator('[data-draft-headline]').textContent();
  if (!headline || restoredHeadline !== headline) throw new Error('Draft was not restored from sessionStorage');
  if (
    (await page.getByRole('button', { name: 'Премиальный' }).getAttribute('aria-pressed')) !==
      'true' ||
    (await page.getByRole('button', { name: 'Янтарь' }).getAttribute('aria-pressed')) !== 'true'
  ) {
    throw new Error('Design choice was not restored from sessionStorage');
  }
  const storedDraft = await page.evaluate(() => sessionStorage.getItem('wcb-site-builder-v1'));

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
  const mobileHomeAcceptCookies = mobilePage.getByRole('button', { name: 'Принять' });
  if (await mobileHomeAcceptCookies.isVisible().catch(() => false)) {
    await mobileHomeAcceptCookies.click();
  }
  if (!(await mobilePage.getByRole('link', { name: /Создать свой сайт/ }).isVisible())) {
    throw new Error('Mobile hero builder CTA is not visible');
  }
  await mobilePage.screenshot({ path: path.join(outputDir, 'home-cta-mobile.png'), fullPage: false });
  await mobilePage.goto(`${baseUrl}/create`, { waitUntil: 'networkidle' });
  await mobilePage.evaluate((value) => {
    if (value) sessionStorage.setItem('wcb-site-builder-v1', value);
  }, storedDraft);
  await mobilePage.reload({ waitUntil: 'networkidle' });
  const mobileAcceptCookies = mobilePage.getByRole('button', { name: 'Принять' });
  if (await mobileAcceptCookies.isVisible().catch(() => false)) await mobileAcceptCookies.click();
  await mobilePage.screenshot({ path: path.join(outputDir, 'mobile.png'), fullPage: true });

  console.log(
    JSON.stringify(
      {
        ok: true,
        headline,
        restored: true,
        designRestored: true,
        localStyleSwitching: builderRequests === requestsAfterGeneration,
        anchorNavigation: true,
        leadVisible: await page.getByText('Хотите превратить его в рабочий сайт?').isVisible(),
        consoleErrors: errors,
        screenshots: [
          path.join(outputDir, 'desktop.png'),
          path.join(outputDir, 'mobile.png'),
          path.join(outputDir, 'template-business.png'),
          path.join(outputDir, 'template-tech.png'),
          path.join(outputDir, 'home-cta.png'),
          path.join(outputDir, 'home-cta-mobile.png'),
        ],
      },
      null,
      2,
    ),
  );
  await desktop.close();
  await mobile.close();
} finally {
  await browser.close();
}
