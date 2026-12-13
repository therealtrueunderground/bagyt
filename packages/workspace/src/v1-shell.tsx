import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { atlasLenses, relatedV1, searchV1, v1Node } from '@bagyt/journeys';
import type { V1Tool } from '@bagyt/journeys';
import { HomeApproach } from './v1-approach';
import './v1-shell.css';

const sections = ['home', 'atlas', 'workshop', 'projects', 'path'] as const;
export type V1Section = typeof sections[number];
type Lang = 'ru' | 'kk';
type Depth = 'guided' | 'compare' | 'studio';
type ProjectLink = { title: string; open: () => void };
type ShellProps = {
  platform: 'web' | 'desktop' | 'mobile';
  lang: Lang;
  mode: Depth;
  section: V1Section | 'settings' | 'family';
  navigate: (section: V1Section) => void;
  onSelectNode: (id: string, source?: 'charyn') => void;
  onSettings: () => void;
  onFamily: () => void;
  projects?: readonly ProjectLink[];
  mainRef?: Ref<HTMLElement>;
  children: ReactNode;
};

const words = {
  ru: {
    nav: 'Разделы BAĞYT', skip: 'К содержанию',
    home: 'Главная', atlas: 'Атлас', workshop: 'Мастерская', projects: 'Проекты', path: 'Мой путь',
    settings: 'Настройки', family: 'Семья', search: 'Поиск', close: 'Закрыть',
    find: 'Поиск по BAĞYT', hint: 'Тема, профессия или проект',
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
    find: 'BAĞYT ішінен іздеу', hint: 'Тақырып, мамандық немесе жоба',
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
    const includes = (title: string) => title.toLocaleLowerCase(lang).includes(term);
    for (const item of scope === 'own' ? [] : searchV1(term, lang)) {
      if (scope === 'roles' && !item.id.startsWith('profession:')) continue;
      matches.push({ ...item, open: () => onSelectNode(item.id) });
    }
    for (const section of scope === 'all' ? sections : []) {
      if (includes(t[section])) matches.push({ title: t[section], kind: 'BAĞYT', open: () => navigate(section) });
    }
  }
  // The graph already ranks bilingual topic matches; shortcuts come after them.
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

export function V1Shell(props: ShellProps) {
  const { platform, section, mode, lang, navigate, onSettings, onFamily, mainRef, children } = props;
  const t = words[lang];
  const active = (id: ShellProps['section']) => section === id ? 'page' : undefined;
  return <div className="v1-shell" data-platform={platform} data-help-mode={mode} data-section={section} lang={lang}>
    <button className="v1-skip" type="button" onClick={() => document.getElementById('main')?.focus()}>{t.skip}</button>
    <header className="v1-top">
      <strong className="v1-brand">BAĞYT</strong>
      <Search lang={lang} projects={props.projects} navigate={navigate} onSelectNode={props.onSelectNode} />
      <button type="button" aria-current={active('family')} onClick={onFamily}>{t.family}</button>
      <button type="button" aria-label={t.settings} aria-current={active('settings')} onClick={onSettings}>
        {t.settings}<span className="v1-locale">{lang === 'ru' ? 'РУС' : 'ҚАЗ'}</span>
      </button>
    </header>
    <div className="v1-rail">
      <nav className="v1-nav" aria-label={t.nav}>
        {sections.map(id => <button key={id} type="button" data-section={id} aria-current={active(id)}
          onClick={() => navigate(id)}><span aria-hidden="true" className="v1-symbol"/><span>{t[id]}</span></button>)}
      </nav>
      {platform === 'desktop' && <>
        <section className="v1-rail-group" aria-labelledby="v1-rail-atlas">
          <h2 id="v1-rail-atlas">{t.atlas}</h2>
          <button type="button" data-rail-flagship onClick={()=>props.onSelectNode('interest:space')}>
            {lang==='ru'?'Космическая лаборатория':'Ғарыш зертханасы'}
          </button>
          {mode==='guided' ? ['phenomenon:space-earth','phenomenon:light','phenomenon:evidence-charyn'].map(id=>{
            const node=v1Node(id,lang);
            return node&&<button key={id} type="button" data-rail-example={id} onClick={()=>props.onSelectNode(id)}>{node.title}</button>;
          }) : entries.map(entry => <button key={entry} type="button" data-rail-catalog={entry}
            onClick={() => props.onSelectNode('catalog:' + entry)}>{t.categories[entry]}</button>)}
        </section>
        {!!props.projects?.length && <section className="v1-rail-group" aria-labelledby="v1-rail-projects">
          <h2 id="v1-rail-projects">{t.shelf}</h2>
          {props.projects.slice(0, 3).map((item, i) => <button key={i} type="button" dir="auto" onClick={item.open}>{item.title}</button>)}
        </section>}
      </>}
    </div>
    <main className="v1-main" ref={mainRef} id="main" tabIndex={-1}>{children}</main>
  </div>;
}

export type HomeProps = Pick<ShellProps, 'lang' | 'mode' | 'onSelectNode' | 'navigate'> & {
  onMode?: (value: Depth) => void;
  onStart: (tool: V1Tool) => void;
  resume?: ProjectLink | null;
  recent?: readonly ProjectLink[];
  disabled?: boolean;
};

export function V1Home({ lang, mode, onMode, onSelectNode, navigate, onStart, resume, recent, disabled }: HomeProps) {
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

    <HomeApproach lang={lang} mode={mode} onMode={onMode} onSelectNode={onSelectNode} onStart={onStart}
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
