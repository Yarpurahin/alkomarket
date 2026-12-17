import { useEffect, useState } from 'react';

export async function api<T>(path: string, method = 'GET', data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method, signal,
    headers: data === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Не удалось выполнить запрос');
  }
  const body = await response.text();
  return body ? JSON.parse(body) as T : undefined as T;
}

export function useData<T>(path: string, revision = 0) {
  const [state, setState] = useState<{ data?: T; error?: string; path: string }>({ path: '' });
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, 'GET', undefined, controller.signal)
      .then(data => setState({ data, path }))
      .catch(error => {
        if (!controller.signal.aborted) setState({ error: error.message, path });
      });
    return () => controller.abort();
  }, [path, revision]);
  return state.path === path ? state : { path };
}

export const money = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
}).format;

export const date = (value: string) => new Date(value).toLocaleString('ru-RU', {
  dateStyle: 'short', timeStyle: 'short',
});

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Не удалось выполнить запрос';
}
