import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

type Saved = { name: string; folder: string } | null;

const watchLanguage = (changed: () => void) => {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ['lang'] });
  return () => observer.disconnect();
};

/** A browser shows its own list of downloads. The native window has none, so it says where the file went. */
export function SavedFile() {
  const [notice, setNotice] = useState<{ file: Saved; at: number }>();
  const kk = useSyncExternalStore(watchLanguage, () => document.documentElement.lang) === 'kk';
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const show = (event: Event) => setNotice({ file: (event as CustomEvent<Saved>).detail, at: Date.now() });
    window.addEventListener('bagyt:file-saved', show);
    return () => window.removeEventListener('bagyt:file-saved', show);
  }, []);
  useEffect(() => {
    if (!notice) return;
    // The top layer keeps the notice above the export dialog it answers to.
    box.current?.showPopover?.();
    const timer = window.setTimeout(() => setNotice(undefined), notice.file ? 7000 : 12000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  const { file } = notice;
  return <div ref={box} key={notice.at} popover="manual" className="saved-file" role="status" lang={kk ? 'kk' : 'ru'} data-saved-file={file ? 'saved' : 'failed'}>
    {file ? <><strong>{kk ? 'Файл сақталды' : 'Файл сохранён'}</strong><span>{file.folder} / <bdi>{file.name}</bdi></span></>
      : <><strong>{kk ? 'Файл сақталмады' : 'Файл не сохранён'}</strong>
        <span>{kk ? 'Дискідегі орынды және «Жүктеулер» қалтасына қолжетімділікті тексер.' : 'Проверь место на диске и доступ к папке «Загрузки».'}</span></>}
  </div>;
}
