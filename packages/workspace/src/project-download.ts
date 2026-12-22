import { exportShelf } from '@bagyt/project-store';

/** One archive with every project of the current person. Each file inside opens with the usual project import. */
export async function downloadProjects(locale: 'ru' | 'kk'): Promise<number> {
  const rows = await exportShelf();
  if (!rows.length) return 0;
  // three.js carries this archiver already; its type file points to a package we do not install.
  const { strToU8, zipSync } = await import('three/addons/libs/fflate.module.js') as unknown as { strToU8(text: string): Uint8Array; zipSync(files: Record<string, Uint8Array>): Uint8Array };
  const files: Record<string, Uint8Array> = {};
  for (const { title, text } of rows) {
    const name = title.normalize('NFC').replace(/[\p{C}\\/:*?"<>|]+/gu, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 80) || 'project';
    let file = name + '.json';
    for (let n = 2; Object.hasOwn(files, file); n++) file = `${name} (${n}).json`;
    files[file] = strToU8(text);
  }
  const url = URL.createObjectURL(new Blob([zipSync(files) as BlobPart], { type: 'application/zip' })), link = document.createElement('a');
  link.href = url; link.download = locale === 'kk' ? 'bagyt-jobalar.zip' : 'bagyt-proekty.zip';
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  return rows.length;
}
