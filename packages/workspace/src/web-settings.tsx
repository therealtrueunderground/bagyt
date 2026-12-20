/// <reference types="vite/client" />
import {useCallback, useEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import radixLicense from '../../../ui/radix-primitives.LICENSE.txt?raw';
import threeLicense from '../../../ui/three.LICENSE.txt?raw';
import cannonLicense from '../../../ui/cannon-es.LICENSE.txt?raw';

const modes = ['guided', 'studio'] as const;
type HelpMode = typeof modes[number];
type Language = 'ru' | 'kk';
type Preferences = {
  lang: Language;
  mode: HelpMode | 'compare';
  modeStored: boolean;
  setLanguage: (value: Language) => void;
  setMode: (value: HelpMode) => void;
};
const modeKey = 'bagyt-help-mode';

// Keep the original storage key and the two existing project-independent
// values. Never rewrite a legacy/unknown setting just by opening a document.
export function useHelpMode(): readonly [Preferences['mode'], Preferences['setMode'], boolean] {
  const [preference, setPreference] = useState<{mode: HelpMode; stored: boolean}>(() => {
    try {
      return {mode: localStorage.getItem(modeKey) === 'studio' ? 'studio' : 'guided', stored: true};
    } catch {
      return {mode: 'guided', stored: false};
    }
  });
  const setMode = useCallback((mode: HelpMode) => {
    try {
      if (localStorage.getItem(modeKey) !== mode) localStorage.setItem(modeKey, mode);
      setPreference({mode, stored: true});
    } catch {
      setPreference({mode, stored: false});
    }
  }, []);
  return [preference.mode, setMode, preference.stored];
}

const labels = {
  ru: {
    title: 'Настройки', local: 'На этом устройстве', controls: 'Интерфейс', storage: 'Работы и файлы',
    overview: 'Меняй язык и вид инструментов. Настройки не переписывают сохранённые работы.', language: 'Язык интерфейса', depth: 'Режим работы',
    guided: 'Упрощённый', studio: 'Продвинутый',
    help: {guided: 'Сначала основные инструменты и подсказки по шагам.', studio: 'Сразу доступны дополнительные инструменты и параметры.'},
    intro: 'Выбор сохраняется на этом устройстве и не меняет проекты.',
    temporary: 'Не удалось сохранить режим на устройстве. Сейчас он действует только до перезагрузки.',
    data: 'Мои проекты и экспорт', licenses: 'Лицензии компонентов', close: 'Готово',
  },
  kk: {
    title: 'Баптаулар', local: 'Осы құрылғыда', controls: 'Интерфейс', storage: 'Жұмыстар мен файлдар',
    overview: 'Тіл мен құралдардың көрінісін өзгерт. Баптаулар сақталған жұмыстарды өзгертпейді.', language: 'Интерфейс тілі', depth: 'Жұмыс режимі',
    guided: 'Жеңілдетілген', studio: 'Кеңейтілген',
    help: {guided: 'Алдымен негізгі құралдар мен қадамдық кеңестер көрсетіледі.', studio: 'Қосымша құралдар мен параметрлер бірден қолжетімді.'},
    intro: 'Таңдау осы құрылғыда сақталады. Жобалар өзгермейді.',
    temporary: 'Режимді құрылғыда сақтау мүмкін болмады. Ол қолданбаны қайта жүктегенге дейін ғана жұмыс істейді.',
    data: 'Менің жобаларым және экспорт', licenses: 'Компонент лицензиялары', close: 'Дайын',
  },
} as const;

function PreferenceFields({lang, mode, setLanguage, setMode, modeStored}: Preferences) {
  const t = labels[lang];
  return <>
    <label className="preference-language">{t.language}
      <select value={lang} onChange={e => setLanguage(e.currentTarget.value === 'kk' ? 'kk' : 'ru')}>
        <option value="ru" lang="ru">Русский</option>
        <option value="kk" lang="kk">Қазақша</option>
      </select>
    </label>
    <fieldset>
      <legend>{t.depth}</legend>
      {modes.map(option => <label key={option}>
        <input type="radio" name="web-depth" value={option}
          checked={option === (mode === 'studio' ? 'studio' : 'guided')} onChange={() => setMode(option)}/>
        <span><strong>{t[option]}</strong><small>{t.help[option]}</small></span>
      </label>)}
      <p role="status" data-temporary={!modeStored || undefined}>{modeStored ? t.intro : t.temporary}</p>
    </fieldset>
  </>;
}

export function WebSettings({shelf, orientation, extras, ...settings}: Preferences & {shelf: boolean; orientation: ReactNode; extras?: ReactNode}) {
  const t = labels[settings.lang];
  const credits=<details className="component-credits">
    <summary>{t.licenses}</summary>
    <p>Radix UI Tabs · MIT</p><pre lang="en">{radixLicense}</pre>
    <p>Three.js 0.162.0 · MIT</p><pre lang="en">{threeLicense}</pre>
    <p>cannon-es 0.20.0 · MIT</p><pre lang="en">{cannonLicense}</pre>
  </details>;
  const projects=shelf && <a href="#projects" data-settings-projects>{t.data} <span aria-hidden="true">→</span></a>;
  const i18n=settings.lang === 'kk' ? 'kk_review_pending' : undefined;
  if(!extras)return <section className="web-settings" data-i18n-status={i18n} aria-labelledby="settings-title">
    <h1 id="settings-title">{t.title}</h1><PreferenceFields {...settings}/>{orientation}{projects}{credits}
  </section>;
  return <section className="web-settings settings-desk" data-i18n-status={i18n} aria-labelledby="settings-title">
    <header className="settings-mast">
      <p className="settings-mark">{t.local}</p>
      <h1 id="settings-title">{t.title}</h1>
      <p>{t.overview}</p>
    </header>
    <div className="settings-columns">
      <section className="settings-controls" aria-labelledby="settings-controls-title">
        <h2 id="settings-controls-title">{t.controls}</h2>
        <PreferenceFields {...settings}/>
        {orientation}
      </section>
      <section className="settings-storage" aria-labelledby="settings-storage-title">
        <h2 id="settings-storage-title">{t.storage}</h2>
        {extras}
        {credits}
      </section>
    </div>
  </section>;
}

// Mount beside the active document, not in place of it: draft state, the
// current selection and the viewport all survive a visit to Preferences.
export function PreferencesDialog({onClose, children, ...settings}: Preferences & {onClose: () => void; children?: ReactNode}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const t = labels[settings.lang];
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement;
    node.showModal();
    return () => {
      if (node.open) node.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll: true});
    };
  }, []);
  return <dialog ref={dialog} className="preferences-dialog" aria-labelledby="preferences-heading" lang={settings.lang}
    data-i18n-status={settings.lang === 'kk' ? 'kk_review_pending' : undefined}
    onClose={event => { if (!event.currentTarget.open) onClose(); }}>
    <div className="web-settings">
      <h2 id="preferences-heading">{t.title}</h2>
      <PreferenceFields {...settings}/>
      {children}
    </div>
    <footer><button type="button" onClick={() => dialog.current?.close()}>{t.close}</button></footer>
  </dialog>;
}
