/** Where BAĞYT can be installed: a package for this very device first, everything else in one table below. */
import { useEffect, useState, type ReactNode } from 'react'
import { Bars } from '../../../packages/workspace/src/bars'
import type { Language } from './links'
import { address, notes, packages, packagesFor, size, systemFrom, type Package, type System } from './releases'
import { focusSiteSection } from './site-section-focus'
import { SiteSectionMast } from './site-section-mast'
import './downloads.css'

const systems: Record<System, string> = { windows: 'Windows', android: 'Android', linux: 'Linux', macos: 'Mac', ios: 'iPhone, iPad', chromeos: 'Chromebook' }
const order: System[] = ['android', 'ios', 'windows', 'macos', 'linux', 'chromeos']
/** These get BAĞYT from the browser: there is no file to download. */
const throughBrowser = ['ios', 'macos', 'chromeos'] as const

const words = {
  ru: {
    title: 'Установи BAĞYT', deck: 'Можно и без установки, прямо в браузере. С приложением удобнее: свой значок, весь экран и работа без интернета.', free: 'Бесплатно',
    yours: (name: string) => `Похоже, у тебя ${name}`, get: (name: string) => `Скачать для ${name}`, short: 'Скачать', open: 'Открыть в браузере', all: 'Все устройства', choose: 'Другое устройство', how: 'Как установить',
    needs: {
      exe: 'Windows 10 или 11, 64-разрядная', apk: 'Android 7 или новее, 64-битный процессор', deb: 'Debian 12, Ubuntu 22.04, Mint 21 или новее', appimage: 'Fedora, Arch, openSUSE и другие',
      ios: 'Через Safari, без App Store', macos: 'Через Safari или Chrome', chromeos: 'Через Chrome',
    },
    steps: {
      windows: ['Запусти скачанный файл.', 'Windows может показать окно «Система Windows защитила ваш компьютер»: у сборки нет платной подписи издателя. Нажми «Подробнее», затем «Выполнить в любом случае».', 'Нажми «Установить». Пароль администратора не нужен.'],
      android: ['Открой скачанный файл.', 'Телефон спросит, можно ли ставить приложения из браузера. Разреши: в Google Play BAĞYT пока нет, поэтому он и спрашивает.', 'Нажми «Установить». Доступ к камере, контактам и геолокации приложение не просит.'],
      linux: ['Файл .deb: открой его или выполни sudo apt install ./имя-файла.deb', 'AppImage: разреши запуск командой chmod +x имя-файла и открой.', 'После .deb значок BAĞYT появится в меню приложений.'],
      ios: ['Открой BAĞYT в Safari.', 'Нажми «Поделиться»: это квадрат со стрелкой вверх.', 'Выбери «На экран „Домой“» и нажми «Добавить».'],
      macos: ['Открой BAĞYT в Safari.', 'В меню «Файл» выбери «Добавить в Dock».', 'В Chrome вместо этого нажми значок установки справа в адресной строке.'],
      chromeos: ['Открой BAĞYT в Chrome.', 'Нажми значок установки справа в адресной строке.', 'Подтверди. Значок появится рядом с другими приложениями.'],
    },
    first: 'Интернет нужен только при первом открытии.',
    trust: 'Как проверить, что файл настоящий', trustText: 'Посчитай контрольную сумму SHA-256 и сравни со строкой ниже. В Windows: certutil -hashfile имя-файла SHA256. В Linux: sha256sum имя-файла.',
    know: 'Что приложение отправляет в интернет', knowText: 'Ничего: ни аккаунта, ни рекламы, ни сбора статистики. Помощник Bagyt AI отвечает подсказками из уроков. Интернет нужен только для видео NASA и внешних ссылок.',
    keep: 'Как не потерять свои проекты', keepText: 'Проекты хранятся на том устройстве, где ты их сделал, и сами на другое не переходят. Перед удалением приложения или очисткой браузера сохрани файл проекта и проверь, что он открывается.',
    version: (v: string, d: string) => `Версия ${v} от ${d}`, inside: 'Что в этой версии', strip: 'Поставь на телефон или компьютер', stripText: 'Бесплатно и без регистрации. После установки работает без интернета.', more: 'Другие устройства',
  },
  kk: {
    title: 'BAĞYT-ты орнат', deck: 'Орнатпай-ақ, тікелей браузерде ашуға болады. Қолданбамен ыңғайлырақ: өз белгішесі, толық экран және интернетсіз жұмыс.', free: 'Тегін',
    yours: (name: string) => `Құрылғың ${name} сияқты`, get: (name: string) => `${name} үшін жүктеу`, short: 'Жүктеу', open: 'Браузерде ашу', all: 'Барлық құрылғы', choose: 'Басқа құрылғы', how: 'Қалай орнатамын',
    needs: {
      exe: 'Windows 10 не 11, 64 разрядты', apk: 'Android 7 не одан жаңа, 64 биттік процессор', deb: 'Debian 12, Ubuntu 22.04, Mint 21 не одан жаңа', appimage: 'Fedora, Arch, openSUSE және басқалары',
      ios: 'Safari арқылы, App Store керек емес', macos: 'Safari не Chrome арқылы', chromeos: 'Chrome арқылы',
    },
    steps: {
      windows: ['Жүктелген файлды іске қос.', 'Windows «Система Windows защитила ваш компьютер» терезесін көрсетуі мүмкін: жинақта баспагердің ақылы қолтаңбасы жоқ. «Подробнее», содан кейін «Выполнить в любом случае» түймесін бас.', '«Установить» түймесін бас. Әкімші құпиясөзі керек емес.'],
      android: ['Жүктелген файлды аш.', 'Телефон браузерден қолданба орнатуға рұқсат сұрайды. Рұқсат бер: BAĞYT әзірге Google Play-де жоқ, сондықтан сұрап тұр.', '«Орнату» түймесін бас. Қолданба камераға, контактілерге, геолокацияға рұқсат сұрамайды.'],
      linux: ['.deb файлы: оны аш немесе sudo apt install ./файл-аты.deb пәрменін орында.', 'AppImage: chmod +x файл-аты пәрменімен рұқсат беріп, аш.', '.deb орнатқан соң BAĞYT белгішесі қолданбалар мәзірінде пайда болады.'],
      ios: ['BAĞYT-ты Safari-де аш.', '«Бөлісу» түймесін бас: ол жоғары қараған көрсеткісі бар шаршы.', '«Басты экранға» тармағын таңдап, «Қосу» түймесін бас.'],
      macos: ['BAĞYT-ты Safari-де аш.', '«Файл» мәзірінен «Dock-қа қосу» тармағын таңда.', 'Chrome-да оның орнына мекенжай жолының оң жағындағы орнату белгішесін бас.'],
      chromeos: ['BAĞYT-ты Chrome-да аш.', 'Мекенжай жолының оң жағындағы орнату белгішесін бас.', 'Раста. Белгіше басқа қолданбалардың қасында пайда болады.'],
    },
    first: 'Интернет тек алғаш ашқанда керек.',
    trust: 'Файлдың түпнұсқа екенін қалай тексереміз', trustText: 'SHA-256 бақылау сомасын есептеп, төмендегі жолмен салыстыр. Windows-та: certutil -hashfile файл-аты SHA256. Linux-та: sha256sum файл-аты.',
    know: 'Қолданба интернетке не жібереді', knowText: 'Ештеңе: аккаунт та, жарнама да, статистика жинау да жоқ. Bagyt AI көмекшісі сабақтардағы кеңестермен жауап береді. Интернет тек NASA бейнелері мен сыртқы сілтемелерге керек.',
    keep: 'Жобаларды қалай жоғалтпаймын', keepText: 'Жобалар өзің жасаған құрылғыда сақталады, басқасына өздігінен көшпейді. Қолданбаны жоймас бұрын не браузерді тазаламас бұрын жоба файлын сақтап, ашылатынын тексер.',
    version: (v: string, d: string) => `${v} нұсқасы, ${d}`, inside: 'Бұл нұсқада не бар', strip: 'Телефонға не компьютерге орнат', stripText: 'Тегін әрі тіркелусіз. Орнатқан соң интернетсіз жұмыс істейді.', more: 'Басқа құрылғылар',
  },
} as const

const mine = () => systemFrom(navigator.userAgent, navigator.maxTouchPoints)
const day = (date: string, lang: Language) => new Date(date).toLocaleDateString(lang === 'kk' ? 'kk-KZ' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const row: Record<Package['kind'], string> = { exe: 'Windows', apk: 'Android', deb: 'Linux, .deb', appimage: 'Linux, AppImage' }
const Get = ({ item, children, quiet }: { item: Package; children: ReactNode; quiet?: boolean }) =>
  <a className={quiet ? 'dl-get' : 'action'} href={address(item)} referrerPolicy="no-referrer" data-download={item.kind}>{children} <small>{size(item.bytes)}</small></a>

/** The last thing on the first page: one button that fits the device in hand. */
export function InstallStrip({ lang, href }: { lang: Language; href: string }) {
  const t = words[lang], [system] = useState(mine), item = packagesFor(system)[0]
  return <section className="dl-strip" aria-labelledby="install-strip"><div className="frame">
    <div><h2 id="install-strip">{t.strip}</h2><p>{t.stripText}</p>
      <p className="dl-row">{item && system ? <Get item={item}>{t.get(systems[system])}</Get> : <a className="action" href={href}>{t.how}</a>}<a className="plain-link" href={href}>{t.more} <span aria-hidden="true">→</span></a></p></div>
    <Bars pose="wave" size={200}/></div></section>
}

export default function Downloads({ lang, web }: { lang: Language; web: string | null }) {
  const t = words[lang]
  useEffect(focusSiteSection, []) // This route may mount after the site's own hash handling.
  const [detected] = useState(mine), [system, choose] = useState<System>(detected ?? 'windows')
  const own = packagesFor(system), latest = packages[0], steps = own.length || throughBrowser.some(key => key === system) ? t.steps[system] : t.steps.chromeos
  function show(next: System) { choose(next); const place = document.getElementById('platform-choice'); place?.focus({ preventScroll: true }); place?.scrollIntoView() }
  return <section className="frame availability" data-page="downloads">
    <SiteSectionMast lang={lang} eyebrow={t.free} title={t.title} deck={t.deck} destinations={[{ id: 'platform-choice', label: t.how }, { id: 'all-devices', label: t.all }]}/>
    <div className="dl-mine" id="platform-choice" data-section-focus tabIndex={-1} data-system={system} data-detected={detected ?? 'unknown'}>
      <div>
        <h2 role="status">{detected === system ? t.yours(systems[system]) : systems[system]}</h2>
        <p className="dl-row">{own.map(item => <Get key={item.kind} item={item}>{own.length > 1 ? `${t.short} ${item.kind === 'deb' ? '.deb' : 'AppImage'}` : t.get(systems[system])}</Get>)}
          {web && <a className={own.length ? 'plain-link' : 'action'} href={web} referrerPolicy="no-referrer" data-site-web-action>{t.open}</a>}</p>
        {own.map(item => <p key={item.kind} className="dl-needs">{own.length > 1 && <b>{item.kind === 'deb' ? '.deb: ' : 'AppImage: '}</b>}{t.needs[item.kind]}</p>)}
        <label>{t.choose}<select data-download-platform value={system} onChange={e => choose(e.currentTarget.value as System)}>{order.map(key => <option key={key} value={key}>{systems[key]}</option>)}</select></label>
      </div>
      <div><h3>{t.how}</h3><ol key={system}>{steps.map(step => <li key={step}><span>{step}</span></li>)}</ol>{!own.length && <p className="dl-needs">{t.first}</p>}</div>
    </div>
    <section id="all-devices" data-section-focus tabIndex={-1} aria-labelledby="all-devices-title"><h2 id="all-devices-title">{t.all}</h2>
      <ul className="dl-all">{packages.map(item => <li key={item.kind}><b>{row[item.kind]}</b><span>{t.needs[item.kind]}</span><Get item={item} quiet>{t.short}</Get></li>)}
        {throughBrowser.map(key => <li key={key}><b>{systems[key]}</b><span>{t.needs[key]}</span><button type="button" className="dl-get" onClick={() => show(key)}>{t.how}</button></li>)}</ul>
      {latest && <p className="dl-version">{t.version(latest.version, day(latest.date, lang))}. <a href={notes(latest.version)} target="_blank" rel="noreferrer">{t.inside} ↗</a></p>}</section>
    <div className="answers dl-notes">
      <details><summary>{t.know}</summary><p>{t.knowText}</p></details>
      <details><summary>{t.keep}</summary><p>{t.keepText}</p></details>
      {packages.length > 0 && <details data-checksums><summary>{t.trust}</summary><p>{t.trustText}</p><dl>{packages.map(item => <div key={item.kind}><dt>{item.file}</dt><dd><code>{item.sha256}</code></dd></div>)}</dl></details>}
    </div>
  </section>
}
