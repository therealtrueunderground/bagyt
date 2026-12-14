import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { atlasLenses, relatedV1, searchV1, v1Node } from '@bagyt/journeys';
import type { V1Tool } from '@bagyt/journeys';
import { HomeApproach } from './v1-approach';
import './v1-shell.css';
export { LearningEntry } from './learning-entry';

const sections = ['home', 'atlas', 'workshop', 'projects', 'path'] as const;
export type V1Section = typeof sections[number];
type Lang = 'ru' | 'kk';
type Depth = 'guided' | 'compare' | 'studio';
type ProjectLink = { title: string; open: () => void };
type ShellProps = {
  platform: 'web' | 'desktop' | 'mobile';
  lang: Lang;
  mode: Depth;
  section: V1Section | 'settings' | 'family' | 'learn' | 'studio' | 'community';
  navigate: (section: V1Section) => void;
  onSelectNode: (id: string, source?: 'charyn') => void;
  onSettings: () => void;
  onFamily: () => void;
  onLearning?:()=>void;
  onStudio?:()=>void;
  onCommunity?:()=>void;
  workbench?: boolean;
  projects?: readonly ProjectLink[];
  mainRef?: Ref<HTMLElement>;
  children: ReactNode;
};

const words = {
  ru: {
    nav: 'Разделы BAĞYT', skip: 'К содержанию',
    home: 'Главная', atlas: 'Атлас', workshop: 'Мастерская', projects: 'Проекты', path: 'Мой путь',
    settings: 'Настройки', family: 'Семья', search: 'Поиск', close: 'Закрыть',
    find: 'Поиск по Атласу и проектам', hint: 'Тема Атласа, профессия или проект',
    suggestions: 'Разделы Атласа', matches: 'Найдено', notFound: 'Ничего не нашлось. Попробуй другой запрос или раздел.',
    scope: 'Где искать', scopes: { all: 'Везде', knowledge: 'Атлас', roles: 'Профессии', own: 'Мои проекты' },
    interests: 'Что ещё исследовать?', allInterests: 'Все интересы',
    start: { guided: 'Что тебе интересно?', compare: 'Что хочется узнать?', studio: 'Над чем поработаем?' },
    returning: 'Продолжить работу', more: 'Другие проекты', resume: 'Открыть проект',
    questions: 'Вопросы из Атласа', create: 'Создать с нуля',
    actions: { light: 'Собрать сцену', guide: 'Написать сценарий', plan: 'Начертить план' },
    all: 'Все проекты', shelf: 'Твои проекты', browse: 'С чего начать', categories: atlasLenses.ru,
  },
  kk: {
    nav: 'BAĞYT бөлімдері', skip: 'Мазмұнға өту',
    home: 'Басты бет', atlas: 'Атлас', workshop: 'Шеберхана', projects: 'Жобалар', path: 'Менің жолым',
    settings: 'Баптаулар', family: 'Отбасы', search: 'Іздеу', close: 'Жабу',
    find: 'Атлас пен жобалардан іздеу', hint: 'Атлас тақырыбы, мамандық не жоба',
    suggestions: 'Атлас бөлімдері', matches: 'Нәтиже саны', notFound: 'Ештеңе табылмады. Басқа сөзді не бөлімді таңдап көр.',
    scope: 'Іздеу аясы', scopes: { all: 'Бәрі', knowledge: 'Атлас', roles: 'Мамандықтар', own: 'Менің жобаларым' },
    interests: 'Тағы нені зерттейміз?', allInterests: 'Барлық бағыт',
    start: { guided: 'Саған не қызық?', compare: 'Не білгің келеді?', studio: 'Бүгін немен айналысамыз?' },
    returning: 'Жұмысты жалғастыру', more: 'Басқа жобалар', resume: 'Жобаны ашу',
    questions: 'Атластағы сұрақтар', create: 'Жаңадан бастау',
    actions: { light: 'Сахна жасау', guide: 'Сценарий жазу', plan: 'Жоспар сызу' },
    all: 'Барлық жоба', shelf: 'Жобаларың', browse: 'Неден бастаймыз?', categories: atlasLenses.kk,
  },
} as const;

const tools: readonly V1Tool[] = ['light', 'guide', 'plan'];
const entries = ['interest', 'subject', 'concept', 'profession', 'template'] as const;
type SearchProps = Pick<ShellProps, 'lang' | 'navigate' | 'onSelectNode' | 'projects'>;
type Match = ProjectLink & { kind: string };
const scopes = ['all','knowledge','roles','own'] as const;
const firstInterests = ['game','space','robot','print-art','nature','evidence'] as const;
const actions = [
  ['#create/cover','Сделать свою обложку','Өз мұқабаңды жасау','обложка обложку мұқаба'],
  ['#atlas/moon','Сравнить фазы Луны','Ай фазаларын салыстыру','луна луны ай'],
  ['#atlas/charyn','Проверить историю Чарына','Шарын тарихын тексеру','чарын шарын'],
  ['#learn/reading','Книги и чтение','Кітаптар және оқу','книга книги чтение кітап'],
  ['#learn/virtual-circuit','Ток в учебной цепи','Оқу тізбегіндегі ток','цепь тізбек'],
  ['#learn/station-scale','Масштаб и площадь панели','Масштаб және панель ауданы','масштаб'],
  ['#workshop','Начать свою работу','Өз жұмысыңды бастау','мастерская шеберхана сделать жасау'],
] as const;

function Search({ lang, projects, navigate, onSelectNode }: SearchProps) {
  const t = words[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<typeof scopes[number]>('all');
  const term = query.trim().toLocaleLowerCase(lang);
  const matches: Match[] = [];
  if (scope === 'own' || (scope === 'all' && term)) {
    const tokens = term.normalize('NFKC').split(/\s+/u);
    for (const item of projects ?? []) {
      const title = item.title.normalize('NFKC').toLocaleLowerCase(lang);
      if (tokens.every(token => title.includes(token))) matches.push({ ...item, kind: t.projects });
    }
  }
  if (term) {
    const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase(lang).replace(/ё/g, 'е');
    const tokens = normalize(term).split(/\s+/u);
    const includes = (title: string) => tokens.every(token => normalize(title).includes(token));
    if (scope === 'all') for (const [hash, ru, kk, hints] of actions) {
      const title = lang === 'ru' ? ru : kk;
      if (includes(title + ' ' + hints)) matches.push({ title, kind: lang === 'ru' ? 'Открыть' : 'Ашу', open: () => { window.location.hash = hash; } });
    }
    for (const item of scope === 'own' ? [] : searchV1(term, lang)) {
      if (scope === 'roles' && !item.id.startsWith('profession:')) continue;
      matches.push({ ...item, open: () => onSelectNode(item.id) });
    }
    for (const section of scope === 'all' ? sections : []) {
      if (includes(t[section])) matches.push({ title: t[section], kind: 'BAĞYT', open: () => navigate(section) });
    }
  }
  // A matching activity is actionable; graph and lens results remain available below it.
  for (const entry of [...entries, 'phenomenon'] as const) {
    if (scope === 'own' || (scope === 'roles' && entry !== 'profession')) continue;
    if (!term || [words.ru, words.kk].some(locale => locale.categories[entry].toLowerCase().includes(term))) {
      matches.push({title: t.categories[entry], kind: t.atlas, open: () => onSelectNode('catalog:' + entry)});
    }
  }

  function show() {
    if (!dialog.current?.open) dialog.current?.showModal();
    input.current?.focus();
    input.current?.select();
  }

  useEffect(() => {
    function shortcut(e: globalThis.KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing || e.defaultPrevented) return;
      if (e.code !== 'KeyK' && e.key.toLowerCase() !== 'k') return;
      if (document.querySelector('dialog[open]') && !dialog.current?.open) return;
      e.preventDefault();
      show();
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);

  function choose(item: Match) {
    dialog.current?.close();
    item.open();
  }

  function move(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && e.target === input.current && matches[0]) {
      e.preventDefault();
      choose(matches[0]);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const results = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-match]'));
      const current = results.indexOf(e.target as HTMLButtonElement);
      if (current < 0 && e.target !== input.current) return;
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? current + 1 : current < 0 ? results.length - 1 : current - 1;
      (results[next] ?? input.current)?.focus();
    }
  }

  return <>
    <button className="v1-find" type="button" aria-label={t.search} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onClick={show}>
      <span className="v1-loupe" aria-hidden="true"/><span className="v1-find-name">{t.search}</span>
      <span className="v1-find-hint">{t.hint}</span><kbd>Ctrl K</kbd>
    </button>
    <dialog ref={dialog} className="v1-search" aria-labelledby="v1-search-title" onKeyDown={move} onClose={() => {setQuery('');setScope('all');}}>
      <div className="v1-search-line">
        <h2 id="v1-search-title">{t.find}</h2>
        <button className="v1-btn" type="button" onClick={() => dialog.current?.close()}>{t.close}</button>
      </div>
      <input ref={input} role="searchbox" inputMode="search" autoComplete="off" spellCheck={false}
        aria-label={t.hint} placeholder={t.hint} value={query} onChange={e => setQuery(e.currentTarget.value)} />
      <div className="v1-search-scopes" role="group" aria-label={t.scope}>
        {scopes.map(id => <button key={id} type="button" data-search-scope={id} aria-pressed={scope===id}
          onClick={() => {setScope(id);input.current?.focus();}}>{t.scopes[id]}</button>)}
      </div>
      <p role="status">{!term && scope !== 'own' ? t.suggestions : matches.length ? t.matches + ': ' + matches.length : t.notFound}</p>
      <div className="v1-matches">
        {matches.map((item, i) => <button key={i} type="button" data-match="" onClick={() => choose(item)}>
          <span dir="auto">{item.title}</span><small>{item.kind}</small>
        </button>)}
      </div>
    </dialog>
  </>;
}

// The mobile document keeps the same routes and guarded callbacks as the rail.
// Render one set of destinations, not parallel lists that duplicate focus stops.
function Destinations(props: ShellProps) {
  const { platform, lang, section, navigate } = props;
  const t = words[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const narrow = '(max-width: 51.999rem)';
  const [small, setSmall] = useState(() => globalThis.matchMedia?.(narrow).matches ?? false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (platform !== 'web' || !globalThis.matchMedia) return;
    const query = window.matchMedia(narrow);
    const update = () => {
      if (!query.matches) { dialog.current?.close(); setExpanded(false); }
      setSmall(query.matches);
    };
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [platform]);
  const full = props.onLearning && props.onStudio && props.onCommunity;
  const compact = !!full && (platform === 'mobile' || (platform === 'web' && small));
  const primary = ['home','workshop','atlas','projects'] as const;
  const secondary = ['learn','studio','community','path'] as const;
  const ids = full ? primary : sections;
  const current = section;
  const secondaryActive = secondary.some(id => id === current);
  function destination(id: typeof ids[number] | typeof secondary[number]) {
    const label = id === 'learn' ? (lang === 'ru' ? 'Уроки и книги' : 'Сабақтар мен кітаптар')
      : id === 'studio' ? (lang === 'ru' ? 'Лаборатории' : 'Зертханалар')
      : id === 'community' ? (lang === 'ru' ? 'Компоненты' : 'Компоненттер')
      : full && id === 'workshop' ? (lang === 'ru' ? 'Сделать' : 'Жасау')
      : full && id === 'atlas' ? (lang === 'ru' ? (compact ? 'Узнать' : 'Исследовать') : 'Зерттеу')
      : full && id === 'projects' ? (lang === 'ru' ? 'Мои работы' : 'Жұмыстар') : t[id];
    const action = id === 'learn' ? props.onLearning : id === 'studio' ? props.onStudio
      : id === 'community' ? props.onCommunity : () => navigate(id);
    return <button key={id} type="button" data-section={id} aria-current={id === current ? 'page' : undefined}
      onClick={() => { dialog.current?.close(); action?.(); }}>
      <span aria-hidden="true" className="v1-symbol"/><span>{label}</span>
      {id === 'studio' && platform === 'desktop' && <small>BAĞYT</small>}
    </button>;
  }
  return <nav className={compact ? 'v1-nav v1-touch-nav' : 'v1-nav'} aria-label={t.nav}>
    {ids.map(destination)}
    {full && <>
      <button ref={more} type="button" data-v1-more="" data-current={secondaryActive || undefined}
        aria-current={secondaryActive && !expanded ? 'page' : undefined}
        aria-label={lang === 'ru' ? 'Другие разделы' : 'Басқа бөлімдер'}
        aria-haspopup="dialog" aria-expanded={expanded} aria-controls="v1-more-dialog"
        onClick={() => { dialog.current?.showModal(); setExpanded(true); }}>
        <span className="v1-more-icon" aria-hidden="true">•••</span>{lang === 'ru' ? 'Ещё' : 'Тағы'}
      </button>
      <dialog id="v1-more-dialog" ref={dialog} className="v1-destinations" aria-labelledby="v1-more-label"
        onClose={() => setExpanded(false)} onCancel={e => { e.preventDefault(); dialog.current?.close(); more.current?.focus(); }}>
        <div><h2 id="v1-more-label">{t.nav}</h2>
          <button type="button" className="v1-btn" onClick={() => dialog.current?.close()}>{t.close}</button>
        </div>
        {secondary.map(destination)}
      </dialog>
    </>}
  </nav>;
}

export function V1Shell(props: ShellProps) {
  const { platform, section, mode, lang, navigate, onSettings, onFamily, mainRef, children } = props;
  const t = words[lang];
  const active = (id: ShellProps['section']) => section === id ? 'page' : undefined;
  return <div className="v1-shell" data-platform={platform} data-help-mode={mode} data-section={section} data-studio-workbench={props.workbench || undefined} lang={lang}>
    <button className="v1-skip" type="button" onClick={() => document.getElementById('main')?.focus()}>{t.skip}</button>
    {!props.workbench && <>
      <header className="v1-top">
        <strong className="v1-brand">BAĞYT</strong>
        <Search lang={lang} projects={props.projects} navigate={navigate} onSelectNode={props.onSelectNode} />
        <button type="button" aria-current={active('family')} onClick={onFamily}>{t.family}</button>
        <button type="button" aria-label={t.settings} aria-current={active('settings')} onClick={onSettings}>
          {t.settings}<span className="v1-locale">{lang === 'ru' ? 'РУС' : 'ҚАЗ'}</span>
        </button>
        <span id="compact-guide-target"/>
      </header>
      <div className="v1-rail">
        <Destinations {...props}/>
        {platform === 'desktop' && <>
          {section !== 'studio' && <section className="v1-rail-group" aria-labelledby="v1-rail-atlas">
            <h2 id="v1-rail-atlas">{t.atlas}</h2>
            <button type="button" data-rail-flagship onClick={()=>props.onSelectNode('interest:space')}>
              {lang==='ru'?'Космическая лаборатория':'Ғарыш зертханасы'}
            </button>
            {mode==='guided' ? ['phenomenon:space-earth','phenomenon:light','phenomenon:evidence-charyn'].map(id=>{
              const node=v1Node(id,lang);
              return node&&<button key={id} type="button" data-rail-example={id} onClick={()=>props.onSelectNode(id)}>{node.title}</button>;
            }) : entries.map(entry => <button key={entry} type="button" data-rail-catalog={entry}
              onClick={() => props.onSelectNode('catalog:' + entry)}>{t.categories[entry]}</button>)}
          </section>}
          {!!props.projects?.length && <section className="v1-rail-group" aria-labelledby="v1-rail-projects">
            <h2 id="v1-rail-projects">{t.shelf}</h2>
            {props.projects.slice(0, 3).map((item, i) => <button key={i} type="button" dir="auto" onClick={item.open}>{item.title}</button>)}
          </section>}
        </>}
      </div>
    </>}
    <main className="v1-main" ref={mainRef} id="main" tabIndex={-1}>{children}</main>
  </div>;
}

export type HomeProps = Pick<ShellProps, 'lang' | 'mode' | 'onSelectNode' | 'navigate'> & {
  onStart: (tool: V1Tool) => void;
  resume?: ProjectLink | null;
  recent?: readonly ProjectLink[];
  disabled?: boolean;
};

export function V1Home({ lang, mode, onSelectNode, navigate, onStart, resume, recent, disabled }: HomeProps) {
  const t = words[lang];
  // Public graph entries, never ranked by the child's behaviour.
  const questions = searchV1('', lang).filter(node => node.id.startsWith('phenomenon:') &&
    (mode!=='guided'||['phenomenon:space-earth','phenomenon:guide','phenomenon:nature'].includes(node.id)));
  const interests = firstInterests.flatMap(key => {
    const item = v1Node('interest:' + key, lang);
    const example = item && relatedV1(item.id, lang).find(link => link.relation === 'notices');
    return item ? [{...item, example}] : [];
  });
  const launch = <div className="v1-launch">
    {tools.map(tool => <button type="button" key={tool} className="v1-btn" data-home-start={tool} disabled={disabled}
      onClick={() => onStart(tool)}>{t.actions[tool]}</button>)}
  </div>;
  const create = mode === 'guided'
    ? <details className="v1-direct"><summary>{t.create}</summary>{launch}</details>
    : <section className="v1-start"><h2>{t.create}</h2>{launch}</section>;

  return <div className="v1-home">
    {(resume || !!recent?.length) && <div className="v1-home-title">
      <h1>{resume ? t.returning : t.start[mode]}</h1>
      <button type="button" className="v1-all" onClick={() => navigate('projects')}>{t.all}</button>
    </div>}
    {resume && <button type="button" className="v1-resume" disabled={disabled} onClick={resume.open}>
      <strong dir="auto">{resume.title}</strong><span>{t.resume} <span aria-hidden="true">→</span></span>
    </button>}
    {!!recent?.length && mode !== 'guided' && <section className="v1-recent">
      <h2>{resume ? t.more : t.shelf}</h2>
      {recent.slice(0, 3).map((item, i) =>
        <button key={i} type="button" disabled={disabled} onClick={item.open} dir="auto">{item.title}</button>)}
    </section>}

    <HomeApproach lang={lang} mode={mode} onSelectNode={onSelectNode} onStart={onStart}
      disabled={disabled} navigate={navigate} resume={resume} recent={recent} withExhibit title={resume || recent?.length ? undefined : t.start[mode]}/>
    {!!interests.length && <section className="v1-interest-start" aria-labelledby="v1-interests-heading">
      <div className="v1-home-title">
        <h2 id="v1-interests-heading">{t.interests}</h2>
        <button type="button" className="v1-all" onClick={() => onSelectNode('catalog:interest')}>{t.allInterests} <span aria-hidden="true">→</span></button>
      </div>
      <ul>{interests.map(item => <li key={item.id}>
        <button type="button" data-home-interest={item.id} onClick={() => onSelectNode(item.id)}>
          <strong>{item.title}</strong>
          {item.example && <span>{item.example.title}</span>}
          <span aria-hidden="true">→</span>
        </button>
      </li>)}</ul>
    </section>}
    <div className="v1-directory">
      <section className="v1-categories">
        <h2>{t.browse}</h2>
        <div>
          {entries.map(entry =>
            <button type="button" key={entry} data-home-catalog={entry}
              onClick={() => onSelectNode('catalog:' + entry)}>{t.categories[entry]}<span aria-hidden="true">→</span></button>)}
        </div>
      </section>
      <section>
        <div className="v1-home-title">
          <h2>{t.questions}</h2>
          <button type="button" className="v1-all" onClick={() => onSelectNode('catalog:phenomenon')}>{t.categories.phenomenon}</button>
        </div>
        <div className="v1-questions">
          {questions.map(node => {
            const group = node.group;
            const key = node.id.slice('phenomenon:'.length);
            const subject = v1Node('subject:' + key, lang) ?? relatedV1(node.id, lang)
              .flatMap(link => link.relation === 'explains' ? relatedV1(link.id, lang) : [])
              .find(link => link.relation === 'studies');
            const role = v1Node('profession:' + key, lang);
            return <article key={node.id} data-topic={group} data-home-question={node.id}>
              <button type="button" className="v1-question" onClick={() => onSelectNode(node.id)}>
                {subject && <span className="v1-subject">{subject.title}</span>}
                <strong>{node.title}</strong>
              </button>
              {mode !== 'guided' && role && <button className="v1-role" type="button" onClick={() => onSelectNode(role.id)}>
                <span>{role.kind}</span><strong>{role.title}</strong>
              </button>}
            </article>;
          })}
        </div>
      </section>
    </div>
    {create}
  </div>;
}
