import { useEffect,useState } from 'react';
import { focusSiteSection } from './site-section-focus';
import { SiteSectionMast } from './site-section-mast';
import { copy } from './content';
import type { Language } from './links';
import { releaseFor, type Release, type ReleasePlatform } from './releases';

const systems: Record<ReleasePlatform, string> = {
  linux: 'Linux', windows: 'Windows', macos: 'macOS', android: 'Android', ios: 'iOS'
};
const desktop: ReleasePlatform[] = ['linux', 'windows', 'macos'];
const mobile: ReleasePlatform[] = ['android', 'ios'];
type Choice = ReleasePlatform | 'all';

const words = {
  ru: {
    platform: 'Платформа', all: 'Все платформы', detected: 'Вероятная система:', unknown: 'Не удалось определить систему.',
    recommend: 'Рекомендуем', choose: 'Выбери платформу для проверки.', missing: 'Проверенного установщика нет.',
    studio: 'Рабочее пространство для сборки моделей и сравнения экспериментов на компьютере.',
    mobile: 'Приложение для занятий на телефоне или планшете с сенсорным управлением.',
    download: 'Скачать', version: 'Версия', date: 'Дата выпуска', size: 'Размер файла', bytes: 'байт',
    needs: 'Системные требования', install: 'Установка', changes: 'Что изменилось', hash: 'Контрольная сумма',
    arch: 'Архитектура', signature: 'Подпись', verified: 'Проверена для этого файла',
    unavailableHint: 'Пока можно пользоваться Web. Лабораторные сборки не предлагаются как установщики.',
    protect: 'Как сохранить свои проекты?',
    backup: 'Работы не переносятся автоматически между устройствами. Перед обновлением, удалением приложения или очисткой данных браузера сохрани файл проекта отдельно и проверь, что копия открывается.'
  },
  kk: {
    platform: 'Платформа', all: 'Барлық платформалар', detected: 'Болжамды жүйе:', unknown: 'Жүйені анықтау мүмкін болмады.',
    recommend: 'Ұсынылатын нұсқа', choose: 'Тексеру үшін платформаны таңда.', missing: 'Тексерілген орнату файлы жоқ.',
    studio: 'Компьютерде модель құрастырып, тәжірибе нәтижелерін салыстыруға арналған жұмыс ортасы.',
    mobile: 'Сенсорлық экраны бар телефонда немесе планшетте оқуға арналған қолданба.',
    download: 'Жүктеп алу', version: 'Нұсқа', date: 'Шыққан күні', size: 'Файл көлемі', bytes: 'байт',
    needs: 'Жүйелік талаптар', install: 'Орнату', changes: 'Не өзгерді?', hash: 'Бақылау сомасы',
    arch: 'Архитектура', signature: 'Қолтаңба', verified: 'Осы файл үшін тексерілді',
    unavailableHint: 'Әзірге Web нұсқасын қолдануға болады. Сынақ жинақтары орнату файлы ретінде ұсынылмайды.',
    protect: 'Жобаларымды қалай сақтаймын?',
    backup: 'Жұмыстар басқа құрылғыға автоматты түрде көшірілмейді. Қолданбаны жаңарту не жою алдында немесе браузер деректерін тазартпас бұрын жоба файлын бөлек сақтап, көшірменің ашылатынын тексер.'
  }
};

// A local hint, never proof of compatibility or permission to serve a package.
function suggestPlatform(): ReleasePlatform | undefined {
  const ua = navigator.userAgent;
  if (/Windows Phone|CrOS/i.test(ua)) return;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Windows NT/i.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macos';
  if (/Linux/i.test(ua)) return 'linux';
}

function Package({ item, lang }: { item: Release; lang: Language }) {
  const t = words[lang];
  return <section className="release-file" data-download-target={item.platform} data-release-status="verified">
    <h3>{systems[item.platform]}</h3>
    <dl>
      <div><dt>{t.arch}</dt><dd>{item.platform === 'linux' ? 'amd64' : 'arm64'}</dd></div>
      <div><dt>{t.signature}</dt><dd>{t.verified}</dd></div>
      <div><dt>{t.version}</dt><dd>{item.version}</dd></div>
      <div><dt>{t.date}</dt><dd><time dateTime={item.date}>{item.date}</time></dd></div>
      <div><dt>{t.size}</dt><dd>{item.bytes.toLocaleString(lang)} {t.bytes}</dd></div>
      <div><dt>{t.needs}</dt><dd>{item.requirements[lang]}</dd></div>
      <div><dt>{t.install}</dt><dd>{item.install[lang]}</dd></div>
      <div><dt>{t.changes}</dt><dd><ul>{item.changes[lang].map((change,i) => <li key={i}>{change}</li>)}</ul></dd></div>
      <div><dt>{t.hash} · SHA-256</dt><dd><code dir="ltr">{item.sha256}</code></dd></div>
    </dl>
    <a className="action" download={item.filename} href={item.url} referrerPolicy="no-referrer">
      {t.download} · {item.filename}
    </a>
  </section>;
}

function NativeProduct({ product, choice, lang }: {
  product: 'studio' | 'mobile'; choice: Choice; lang: Language;
}) {
  const platforms = product === 'studio' ? desktop : mobile;
  const targets = choice !== 'all' && platforms.includes(choice) ? [choice] : platforms;
  const available: Release[] = [];
  const missing: ReleasePlatform[] = [];
  for (const system of targets) {
    const item = releaseFor(system, location.origin);
    if (item) available.push(item);
    else missing.push(system);
  }
  return <article data-download-product={product}>
    <div className="path">
      <h2>BAĞYT {product === 'studio' ? 'Studio' : 'Mobile'}
        <small>{product === 'studio' ? copy[lang].desktop : copy[lang].phone}</small>
      </h2>
      <p>{words[lang][product]}</p>
      <div className="release-status">
        {available.length > 0 && <strong>{available.map(item => systems[item.platform]).join(' · ')}</strong>}
        {missing.length > 0 && <p>
          {missing.map((system,i) => <span key={system} data-download-target={system} data-release-status="unavailable">
            {i > 0 && ' · '}{systems[system]}
          </span>)}
          <small>{words[lang].missing}</small>
        </p>}
      </div>
    </div>
    {available.map(item => <Package key={item.platform} item={item} lang={lang}/>)}
  </article>;
}

export default function Downloads({ lang, home, web }: { lang: Language; home: string; web: string | null }) {
  const t = copy[lang], d = words[lang];
  useEffect(focusSiteSection,[]); // This route may mount after the Site's initial hash handling.
  const [detected] = useState(suggestPlatform);
  const [choice, setChoice] = useState<Choice>(detected ?? 'all');
  const item = choice === 'all' ? undefined : releaseFor(choice, location.origin);
  const hasPackages = [...desktop,...mobile].some(platform => releaseFor(platform, location.origin));
  const recommendation = item ? (desktop.includes(item.platform) ? 'Studio' : 'Mobile') : web ? 'Web' : null;
  return <section className="frame availability" data-page="downloads">
    <SiteSectionMast lang={lang} eyebrow={t.preview} title={t.availability} deck={t.notice}
      destinations={[{id:'browser-availability',label:'BAĞYT Web'},{id:'platform-choice',label:d.platform}]}/>
    {!hasPackages && web && <p data-native-release-state="unavailable">{d.unavailableHint}</p>}
    <div className="download-choice" id="platform-choice" data-section-focus tabIndex={-1}>
      <div data-download-recommendation data-detected={detected ?? 'unknown'} role="status">
        <p>{detected ? d.detected + ' ' + systems[detected] : d.unknown}</p>
        <strong>{recommendation ? d.recommend + ': BAĞYT ' + recommendation : d.choose}</strong>
      </div>
      <label>{d.platform}
        <select data-download-platform value={choice} onChange={e => setChoice(e.target.value as Choice)}>
          <option value="all">{d.all}</option>
          {[...desktop, ...mobile].map(system => <option key={system} value={system}>{systems[system]}</option>)}
        </select>
      </label>
    </div>
    <article className="path" id="browser-availability" data-section-focus tabIndex={-1} data-download-product="web">
      <h2>BAĞYT Web<small>{t.browser}</small></h2>
      <p>{t.browserInfo}</p>
      {web ? <a className="action" href={web} referrerPolicy="no-referrer" data-site-web-action>{t.available}<span aria-hidden="true">↗</span></a>
        : <p role="status">{t.unavailable}</p>}
    </article>
    <NativeProduct product="studio" choice={choice} lang={lang}/>
    <NativeProduct product="mobile" choice={choice} lang={lang}/>
    <details><summary>{d.protect}</summary><p>{d.backup}</p></details>
    <a className="plain-link" href={home}><span aria-hidden="true">←</span> {t.back}</a>
  </section>;
}
