const chunks = [
  () => import('./reading-corpus-1.ts'),
  () => import('./reading-corpus-2.ts'),
  () => import('./reading-corpus-3.ts'),
  () => import('./reading-corpus-4.ts'),
  () => import('./reading-corpus-5.ts'),
] as const;
const counts = [65, 98, 95, 74, 28] as const;
type Chapter = { title: string; text: string };

function isChapter(value: unknown): value is Chapter {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.title === 'string' && row.title.length > 0
    && typeof row.text === 'string' && row.text.length > 100;
}
export async function loadWarAndPeace() {
  if (typeof DecompressionStream !== 'function') throw new Error('Local edition compression is not supported');
  const chapters: Chapter[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const packed = (await chunks[i]!()).default;
    const bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const result: unknown = JSON.parse(await new Response(stream).text());
    if (!Array.isArray(result) || result.length !== counts[i] || !result.every(isChapter))
      throw new Error('Invalid embedded volume');
    chapters.push(...result);
  }
  return {
    format: 'bagyt.reading/1', title: 'Война и мир', author: 'Лев Николаевич Толстой',
    language: 'ru', chapters,
  } as const;
}
