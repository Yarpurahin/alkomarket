import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import startLocal from '../tests/e2e/setup.ts';

const target = process.argv[2];
const address = new URL(target ?? 'http://127.0.0.1:' + (process.env.E2E_PORT || 3110));
if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password) {
  throw new Error('Ожидается адрес собственного тестового стенда HTTP(S).');
}
const cleanup = target ? undefined : await startLocal();

async function measure(concurrency) {
  const count = 100;
  const measurements = [];
  let failures = 0;
  let next = 0;
  const start = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next++ < count) {
      const at = performance.now();
      try {
        const response = await fetch(address, { signal: AbortSignal.timeout(8000) });
        await response.arrayBuffer();
        if (!response.ok) failures++;
      } catch {
        failures++;
      } finally {
        measurements.push(performance.now() - at);
      }
    }
  }));
  const elapsed = (performance.now() - start) / 1000;
  measurements.sort((a, b) => a - b);
  return {
    requests: count, concurrency, successful: count - failures, failures,
    requestsPerSecond: Number((count / elapsed).toFixed(1)),
    meanMs: Number((measurements.reduce((sum, at) => sum + at, 0) / count).toFixed(1)),
    p95Ms: Number(measurements[Math.ceil(count * 0.95) - 1].toFixed(1)),
  };
}

try {
  await (await fetch(address, { signal: AbortSignal.timeout(20000) })).arrayBuffer();
  const results = [await measure(10), await measure(50)];
  console.table(results);
  await mkdir('test-results', { recursive: true });
  await writeFile('test-results/load.json', JSON.stringify({ target: address.origin, results }, null, 2));
  if (results.some(result => result.failures > 0)) process.exitCode = 1;
} finally {
  await cleanup?.();
}
