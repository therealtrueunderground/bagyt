import type { GuideAiBridge } from '@bagyt/workspace';

/**
 * Web Bagyt AI bridge. The local launcher (scripts/launch.mjs) answers on the same
 * origin and holds OPENAI_API_KEY from the project's .env; the page never sees the key.
 * On a static host without that endpoint the chat simply uses the built-in hints.
 */
const endpoint = (path: string) => '/__bagyt/ai/' + path;

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(endpoint(path), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    credentials: 'same-origin', cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw typeof data.error === 'string' ? data.error : 'server';
  return data as T;
}

export const webGuideAi: GuideAiBridge = {
  status: () => post<{ configured: boolean; model: string }>('status', {}),
  ask: request => post<{ text: string }>('ask', request).then(r => r.text),
};
