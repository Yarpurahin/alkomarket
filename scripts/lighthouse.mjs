import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import startLocal, { freePort } from '../tests/e2e/setup.ts';

const target = process.argv[2];
const url = new URL(target ?? 'http://127.0.0.1:' + (process.env.E2E_PORT || 3110));
if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
  throw new Error('Ожидается адрес собственного тестового стенда HTTP(S).');
}
const cleanup = target ? undefined : await startLocal();
let chrome;
try {
  chrome = await launch({
    chromePath: chromium.executablePath(),
    port: await freePort(),
    chromeFlags: ['--headless=new', '--disable-gpu'],
    logLevel: 'silent',
  });
  const result = await lighthouse(url.href, {
    port: chrome.port,
    output: ['html', 'json'],
    logLevel: 'error',
    onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
  });
  if (!result?.report || result.lhr.runtimeError) {
    throw new Error(result?.lhr.runtimeError?.message || 'Lighthouse не вернул результат');
  }
  await mkdir('test-results', { recursive: true });
  await writeFile('test-results/lighthouse.html', result.report[0]);
  await writeFile('test-results/lighthouse.json', result.report[1]);
  console.table(Object.fromEntries(Object.entries(result.lhr.categories)
    .map(([key, category]) => [key, category.score === null ? null : Math.round(category.score * 100)])));
} finally {
  try {
    await chrome?.kill();
  } finally {
    await cleanup?.();
  }
}
