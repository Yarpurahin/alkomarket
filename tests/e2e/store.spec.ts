import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const demoPassword = 'E2E-only-password-123';

test('основная страница, ресурсы и десять карточек каталога', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(request.url());
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url() + ' ' + response.status());
  });
  await page.goto('/');
  await expect(page.locator('.product-card')).toHaveCount(12);
  const milliseconds = await page.evaluate(() =>
    (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).loadEventEnd);
  expect(milliseconds).toBeLessThan(3000);
  await testInfo.attach('Главная, событие load', { body: String(milliseconds), contentType: 'text/plain' });
  const tiles = page.locator('.product-content h3 a');
  const names = (await tiles.allTextContents()).slice(0, 10);
  for (const name of names) {
    await tiles.getByText(name, { exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'К каталогу' }).click();
    await expect(tiles).toHaveCount(12);
  }
  const privacy = await page.request.get('/privacy.html');
  expect(privacy.ok()).toBe(true);
  expect(await privacy.text()).toContain('Политика конфиденциальности');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Скачать политику' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('privacy.html');
  expect(errors).toEqual([]);
});

test('регистрация, поиск, перенос корзины, заказ и выход', async ({ page }) => {
  const email = 'e2e-' + randomUUID() + '@example.test';
  await page.goto('/');
  const search = page.getByRole('textbox', { name: 'Поиск по каталогу' });
  await search.fill('Вишня');
  await search.press('Enter');
  await expect(page.locator('.product-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'В корзину: Valle Rosso' }).click();
  await expect(page.getByRole('link', { name: 'Корзина 1' })).toBeVisible();
  await page.getByRole('link', { name: 'Войти', exact: true }).click();
  await page.getByRole('link', { name: 'Создать аккаунт' }).click();
  await page.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(page.getByText('Введите корректный email')).toBeVisible();
  await page.getByLabel('Имя', { exact: true }).fill('Покупатель');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(demoPassword);
  await page.getByLabel('Подтверждение пароля').fill(demoPassword);
  await page.locator('input[name=consent]').check();
  await page.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(page.getByText('Аккаунт создан.')).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(demoPassword);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Личный кабинет' })).toBeVisible();
  await page.getByRole('link', { name: 'Корзина 1' }).click();
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByText('Valle Rosso', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page.getByRole('link', { name: 'Войти', exact: true })).toBeVisible();
  expect((await page.request.get('/api/orders')).status()).toBe(401);
});

const sizes = [{ width: 360, height: 800 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }];
for (const viewport of sizes) {
  test('адаптивность и доступность при ' + viewport.width + ' px', async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('.product-card')).toHaveCount(12);
    const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await noOverflow()).toBe(true);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Бархат, главная' })).toBeFocused();
    if (viewport.width === 360) {
      const menu = page.getByRole('button', { name: 'Меню', exact: true });
      const nav = page.getByRole('navigation', { name: 'Основное меню' });
      await expect(nav).toBeHidden();
      await menu.focus();
      await menu.press('Enter');
      await expect(nav).toBeVisible();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await page.keyboard.press('Escape');
      await expect(nav).toBeHidden();
      await page.getByRole('link', { name: 'Бархат, главная' }).focus();
    }
    const focusStyle = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    expect(focusStyle).not.toBe('none');
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
    const path = testInfo.outputPath('home-' + viewport.width + '.png');
    await page.screenshot({ path, animations: 'disabled' });
    await testInfo.attach('Главная ' + viewport.width + ' px', { path, contentType: 'image/png' });

    await page.getByRole('link', { name: 'Открыть Valle Rosso' }).click();
    await expect(page.getByRole('heading', { name: 'Valle Rosso', exact: true })).toBeVisible();
    expect(await noOverflow()).toBe(true);
    await page.getByRole('button', { name: 'В корзину', exact: true }).click();
    await page.getByRole('link', { name: 'Корзина 1' }).click();
    await expect(page.getByRole('heading', { name: 'Итого' })).toBeVisible();
    expect(await noOverflow()).toBe(true);
    await page.getByRole('link', { name: 'Войти для оформления' }).click();
    await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible();
    expect(await noOverflow()).toBe(true);
  });
}
