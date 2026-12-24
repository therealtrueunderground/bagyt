import { Garland, SnowCap } from './winter';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { atlasLenses, relatedV1, searchV1, v1Node } from '@bagyt/journeys';
import type { V1Tool } from '@bagyt/journeys';
import { HomeApproach } from './v1-approach';
import type { PublicMatch, SearchPart } from './workbench-search';
import './v1-shell.css';

const sections = ['home', 'atlas', 'workshop', 'projects', 'path'] as const;
export type V1Section = typeof sections[number];
type Lang = 'ru' | 'kk';
type Depth = 'guided' | 'compare' | 'studio';
type ProjectLink = { title: string; open: () => void | boolean | Promise<boolean> };
type ShellProps = {
  platform: 'web' | 'desktop' | 'mobile';
  lang: Lang;
  mode: Depth;
  section: V1Section | 'settings' | 'family' | 'learn' | 'studio' | 'community' | 'account';
  /** Name of the signed-in person, empty for a guest. Absent where accounts do not exist. */
  account?: string;
  onAccount?: () => void;
  navigate: (section: V1Section) => void;
  onSelectNode: (id: string, source?: 'charyn') => void;
  onSettings: () => void;
  onFamily: () => void;
  onLearning?:()=>void;
  onStudio?:()=>void;
  onCommunity?:()=>void;
  workbench?: boolean;
  projects?: readonly ProjectLink[];
  loadSearchProjects?: () => Promise<readonly ProjectLink[]>;
  mainRef?: Ref<HTMLElement>;
  children: ReactNode;
};

const words = {
  ru: {
    nav: 'Разделы BAĞYT', skip: 'К содержанию',
    home: 'Главная', atlas: 'Атлас', workshop: 'Мастерская', projects: 'Проекты', path: 'Мой путь',
    settings: 'Настройки', family: 'Семья', search: 'Поиск', close: 'Закрыть',
    find: 'Поиск в BAĞYT', hint: 'Тема, источник, инструмент или своя работа',
    suggestions: 'Разделы Атласа', matches: 'Найдено', notFound: 'Ничего не нашлось. Попробуй другой запрос или раздел.',
    scope: 'Где искать', scopes: { all: 'Везде', knowledge: 'Знания', roles: 'Профессии', materials: 'Материалы', tools: 'Инструменты', parts: 'Компоненты', own: 'Мои проекты' },
    ownHint:'Введи название. Твои работы не показываются по пустому запросу.', searchHint:'Введи название или понятие.', loading:'Проверяю локальные данные…', stale:'Запись изменилась или недоступна. Поиск обновлён.',
    back:'К результатам', library:'Открыть Studio',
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
    find: 'BAĞYT ішінен іздеу', hint: 'Тақырып, дереккөз, құрал не өз жұмысың',
    suggestions: 'Атлас бөлімдері', matches: 'Нәтиже саны', notFound: 'Ештеңе табылмады. Басқа сөзді не бөлімді таңдап көр.',
    scope: 'Іздеу аясы', scopes: { all: 'Бәрі', knowledge: 'Білім', roles: 'Мамандықтар', materials: 'Материалдар', tools: 'Құралдар', parts: 'Компоненттер', own: 'Менің жобаларым' },
    ownHint:'Атауды енгіз. Сұрау бос болса, жұмыстарың көрсетілмейді.', searchHint:'Атауды немесе ұғымды енгіз.', loading:'Жергілікті деректер тексеріліп жатыр…', stale:'Жазба өзгерген не қолжетімсіз. Іздеу жаңартылды.',
    back:'Нәтижелерге оралу', library:'Studio ашу',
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
type SearchProps = Pick<ShellProps, 'platform' | 'lang' | 'navigate' | 'onSelectNode' | 'projects' | 'loadSearchProjects' | 'onStudio'>;
type Match = ProjectLink & { kind: string; group?:string; part?:SearchPart; key?:string };
const scopes = ['all','knowledge','roles','materials','tools','parts','own'] as const;
const Passport=lazy(()=>import('./spatial-component-passport').then(m=>({default:m.SpatialComponentPassport})));
type SearchCatalog=typeof import('./workbench-search');
const normalizeSearch=(value:string,lang:Lang)=>value.normalize('NFKC').toLocaleLowerCase(lang).replace(/ё/g,'е');
const firstInterests = ['game','space','robot','print-art','nature','evidence'] as const;
const actions = [
  ['#knowledge','Маршруты исследования','Зерттеу бағыттары','практика теория профессия құбылыс тәжірибе мамандық оқу'],
  ['#create/cover','Сделать свою обложку','Өз мұқабаңды жасау','обложка обложку мұқаба'],
  ['#learn/cover-contrast','Почему надпись теряется на фоне?','Неліктен жазу фонмен араласып кетеді?','контраст contrast обложка мұқаба'],
  ['#atlas/moon','Сравнить фазы Луны','Ай фазаларын салыстыру','луна луны ай'],
  ['#atlas/charyn','Проверить историю Чарына','Шарын тарихын тексеру','чарын шарын'],
  ['#learn/reading','Книги и чтение','Кітаптар және оқу','книга книги чтение кітап'],
  ['#learn/virtual-circuit','Ток в учебной цепи','Оқу тізбегіндегі ток','цепь тізбек'],
  ['#learn/station-scale','Масштаб и площадь панели','Масштаб және панель ауданы','масштаб'],
  ['#workshop','Начать свою работу','Өз жұмысыңды бастау','мастерская шеберхана сделать жасау'],
] as const;

function Search({ platform,lang,projects,loadSearchProjects,navigate,onSelectNode,onStudio }: SearchProps) {
  const t = words[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const load = useRef(loadSearchProjects);load.current=loadSearchProjects;
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<typeof scopes[number]>('all');
  const [active,setActive]=useState(false),[refresh,setRefresh]=useState(0);
  const [notice,setNotice]=useState(false),[opening,setOpening]=useState(false);
  const detailFocus=useRef<HTMLButtonElement>(null);
  const [part,setPart]=useState<SearchPart>();
  const [page,setPage]=useState(0);
  const [catalog,setCatalog]=useState<SearchCatalog>();
  const [found,setFound]=useState<{key:string;public:PublicMatch[];parts:SearchPart[];local:readonly ProjectLink[]} >();
  const term = normalizeSearch(query.trim(),lang);
  const key=[term,scope,lang,refresh].join('\u001f');
  const loaded=found?.key===key?found:undefined;
  const preview=useMemo(()=>part&&catalog?catalog.partPreview(part,lang):undefined,[part,catalog,lang]);
  const matches: Match[] = [];
  const tokens = term.split(/\s+/u).filter(Boolean);
  const includes = (title: string) => tokens.length>0&&tokens.every(token => normalizeSearch(title,lang).includes(token));
  useEffect(()=>{
    if(!active||!term)return;
    let live=true;
    const timer=window.setTimeout(()=>{
     const run=async()=>{
      const local=(scope==='own'||scope==='all')&&load.current?await load.current().catch(()=>[]):[];
      if(!live)return;
      if(scope==='own'){setFound({key,local,public:[],parts:[]});return;}
      const registry=await import('./workbench-search');
      if(!live)return;
      const parts=(scope==='all'||scope==='parts')?await registry.searchParts(term,lang):[];
      if(live){setCatalog(registry);setFound({key,local,parts,public:registry.searchPublic(term,lang,platform)});}
     };
     void run().catch(()=>{if(live)setFound({key,local:[],public:[],parts:[]})});
    },120);
    return ()=>{live=false;window.clearTimeout(timer)};
  },[active,key,term,scope,lang,platform]);
  useEffect(()=>{
    if(!active)return;
    const reread=()=>setRefresh(n=>n+1);
    window.addEventListener('focus',reread);
    return ()=>window.removeEventListener('focus',reread);
  },[active]);
  if (term && (scope === 'own' || scope === 'all')) {
    for (const item of (loadSearchProjects?loaded?.local:projects) ?? []) {
      if(includes(item.title))matches.push({...item,kind:t.projects,group:'own'});
    }
  }
  if (term) {
    if (scope === 'all') for (const [hash, ru, kk, hints] of actions) {
      const title = lang === 'ru' ? ru : kk;
      if (includes(title + ' ' + hints)) matches.push({ title, kind:lang==='ru'?'Действие':'Әрекет', group:'action',key:hash,open:()=>{window.location.hash=hash;} });
    }
    for (const item of ['all','knowledge','roles'].includes(scope)?searchV1(term,lang):[]) {
      if (scope === 'roles' && !item.id.startsWith('profession:')) continue;
      matches.push({...item,group:item.id.startsWith('profession:')?'roles':'atlas',key:item.id,open:()=>onSelectNode(item.id)});
    }
    for(const item of loaded?.public??[])if(scope==='all'||scope===item.scope){
     matches.push({title:item.title,kind:item.label,group:item.scope,key:item.id,open:()=>{window.location.hash=item.hash;}});
    }
    for(const part of loaded?.parts??[])matches.push({title:part.title,kind:part.label,group:'parts',key:part.ref,part,open:()=>{}});
    for (const section of scope === 'all' ? sections : []) {
      if (includes(t[section])) matches.push({title:t[section],kind:'BAĞYT',group:'action',key:section,open:()=>navigate(section)});
    }
  }
  for (const entry of [...entries, 'phenomenon'] as const) {
    if(!['all','knowledge','roles'].includes(scope)||(scope==='roles'&&entry!=='profession'))continue;
    if (!term || [words.ru, words.kk].some(locale => normalizeSearch(locale.categories[entry],lang).includes(term))) {
      matches.push({title:t.categories[entry],kind:t.atlas,group:'atlas',key:'catalog:'+entry,open:()=>onSelectNode('catalog:'+entry)});
    }
  }

  const pageSize=24,pageCount=Math.max(1,Math.ceil(matches.length/pageSize)),pageNow=Math.min(page,pageCount-1);
  const visible=matches.slice(pageNow*pageSize,(pageNow+1)*pageSize);

  function show() {
    setActive(true);
    if (!dialog.current?.open) dialog.current?.showModal();
    input.current?.focus();
    input.current?.select();
  }

  function clearSearch() {
    setActive(false);setQuery('');setScope('all');setPart(undefined);setNotice(false);setFound(undefined);setPage(0);
  }

  function closeSearch() {
    dialog.current?.close();
    clearSearch();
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

  async function choose(item:Match){
    if(opening)return;
    if(item.part||item.group==='own'){
     setOpening(true);setNotice(false);
     try{
      if(item.part){
       const resolved=await catalog?.verifiedPart(item.part);
       if(!dialog.current?.open)return;
       if(resolved){setPart(resolved);requestAnimationFrame(()=>detailFocus.current?.focus());return;}
      }else if((await item.open())!==false){closeSearch();return;}
     }catch{ /* Show the stale/data notice instead of opening an unrelated result. */ }
     finally{setOpening(false);}
     if(dialog.current?.open){setNotice(true);setRefresh(n=>n+1);input.current?.focus();}
     return;
    }
    closeSearch();item.open();
  }

  function move(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.nativeEvent.isComposing||part) return;
    if (e.key === 'Enter' && e.target === input.current && visible[0]) {
      e.preventDefault();
      void choose(visible[0]);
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
    <dialog ref={dialog} className="v1-search" aria-labelledby="v1-search-title" onKeyDown={move}
      onCancel={e=>{e.preventDefault();closeSearch();}} onClose={()=>{
        // The native close event is queued. It must not clear a search
        // already reopened (for example, after dismissing a part passport).
        if(!dialog.current?.open)clearSearch();
      }}>
      <div className="v1-search-line">
        <h2 id="v1-search-title">{part?.title??t.find}</h2>
        <button className="v1-btn" type="button" onClick={closeSearch}>{t.close}</button>
      </div>
      {part&&preview?<div className="v1-search-preview" data-search-part-preview>
        <button ref={detailFocus} type="button" className="v1-btn" onClick={()=>{setPart(undefined);requestAnimationFrame(()=>input.current?.focus());}}>{t.back}</button>
        <Suspense fallback={<p role="status">{t.loading}</p>}><Passport {...preview} title={part.title} language={lang}/></Suspense>
        {onStudio&&<button type="button" className="v1-btn" onClick={()=>{closeSearch();onStudio();}}>{t.library}</button>}
      </div>:<>
      <input ref={input} role="searchbox" inputMode="search" autoComplete="off" spellCheck={false} maxLength={120}
        aria-label={t.hint} placeholder={t.hint} value={query} onChange={e=>{setQuery(e.currentTarget.value);setNotice(false);setPage(0);}} />
      <div className="v1-search-scopes" role="group" aria-label={t.scope}>
        {scopes.map(id=><button key={id} type="button" data-search-scope={id} aria-pressed={scope===id}
          onClick={()=>{setScope(id);setNotice(false);setPage(0);input.current?.focus();}}>{t.scopes[id]}</button>)}
      </div>
      <p role="status">{notice?t.stale:!term?(scope==='own'?t.ownHint:matches.length?t.suggestions:t.searchHint):
        !loaded?t.loading:matches.length?t.matches+': '+matches.length:t.notFound}</p>
      <div className="v1-matches">
        {visible.map((item,i)=><button key={item.key??i} type="button" data-match="" data-match-group={item.group} disabled={opening}
          onClick={()=>void choose(item)}><span dir="auto">{item.title}</span><small>{item.kind}</small></button>)}
        {pageCount>1&&<nav className="v1-search-paging" aria-label={lang==='ru'?'Страницы поиска':'Іздеу беттері'}>
         <button type="button" disabled={pageNow===0} onClick={()=>setPage(pageNow-1)}>{lang==='ru'?'Назад':'Артқа'}</button>
         <span>{pageNow+1} / {pageCount}</span>
         <button type="button" disabled={pageNow===pageCount-1} onClick={()=>setPage(pageNow+1)}>{lang==='ru'?'Далее':'Келесі'}</button>
        </nav>}
      </div></>}
    </dialog>
  </>;
}

function ShellUtilities({lang,section,onFamily,onSettings,account,onAccount,before}:Pick<ShellProps,'lang'|'section'|'onFamily'|'onSettings'|'account'|'onAccount'> & {before?:()=>void}) {
  const t = words[lang];
  return <>{onAccount&&<button type="button" data-v1-utility="account" aria-current={section==='account'?'page':undefined}
    aria-label={account?'Аккаунт: '+account:undefined} onClick={()=>{before?.();onAccount();}}>
    <span className="v1-account-name">{account||(lang==='ru'?'Войти':'Кіру')}</span></button>}{(['family','settings'] as const).map(id=><button key={id} type="button" data-v1-utility={id}
    aria-label={id==='settings' ? t.settings : undefined} aria-current={section===id ? 'page' : undefined}
    onClick={()=>{before?.();(id==='family' ? onFamily : onSettings)()}}>
    {t[id]}{id==='settings' && <span className="v1-locale">{lang==='ru' ? 'РУС' : 'ҚАЗ'}</span>}
  </button>)}</>;
}

// Render one set of destinations, not parallel lists that duplicate focus stops.
function Destinations(props: ShellProps & {packed:boolean; changePacking:(packed:boolean)=>void}) {
  const { platform, lang, section, navigate, packed, changePacking } = props;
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
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = nav.current;
    if (!bar || !compact) { changePacking(false); return; }
    const root = document.documentElement;
    let previous: boolean | undefined;
    const measure = () => {
      root.style.setProperty('--v1-touch-bar-size', Math.ceil(bar.getBoundingClientRect().height) + 'px');
      const style = getComputedStyle(bar);
      const usable = bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      // Same five 3.88rem tracks as CSS. Prefer a labelled menu to obscuring
      // the document once the actual text scale would put them on multiple rows.
      const next = usable < 5 * 3.88 * parseFloat(getComputedStyle(root).fontSize);
      if (next === previous) return;
      previous = next;
      const focus = document.activeElement;
      if (dialog.current?.open) {
        dialog.current.close();
        setExpanded(false);
        more.current?.focus();
      } else if (next && (bar.contains(focus) || focus?.matches('.v1-top [data-v1-utility]'))) more.current?.focus();
      changePacking(next);
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    measure();
    observer?.observe(bar);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--v1-touch-bar-size');
    };
  }, [compact, changePacking]);
  const collapsed = compact && packed;
  // Web leads with what a learner opens most; the brand returns to the home page.
  const secondary = compact ? ['books','atlas','workshop','path','community'] as const
    : platform === 'web' ? ['workshop','path','community'] as const : ['path','community'] as const;
  const ids = full ? (compact ? ['home','learn','studio','projects'] as const
    : platform === 'web' ? ['learn','studio','books','atlas','projects'] as const
    : ['home','atlas','learn','workshop','studio','projects'] as const) : sections;
  const reading = section === 'learn' && globalThis.location?.hash === '#learn/reading';
  const current = reading ? 'books' : section;
  const secondaryActive = secondary.some(id => id === current);
  const ru = lang === 'ru';
  const menuHints: Partial<Record<typeof ids[number] | typeof secondary[number], string>> = {
    learn: ru ? 'Короткие уроки с заданиями' : 'Тапсырмалары бар қысқа сабақтар',
    studio: ru ? 'Модели, измерения и свои эксперименты' : 'Модельдер, өлшеулер және өз тәжірибелерің',
    books: ru ? 'Читай и отмечай важное' : 'Оқы және маңыздысын белгіле',
    atlas: ru ? 'Темы, явления и профессии' : 'Тақырыптар, құбылыстар және мамандықтар',
    workshop: ru ? 'Обложка, сцена, аудиогид или план' : 'Мұқаба, сахна, аудиогид немесе жоспар',
    path: ru ? 'Личный журнал наблюдений' : 'Жеке бақылау күнделігі',
    community: ru ? 'Каталог и свои компоненты' : 'Каталог пен өз компоненттерің',
  };
  function closeMore(restoreFocus = false) {
    dialog.current?.close();
    setExpanded(false);
    if (restoreFocus) more.current?.focus();
  }
  function destination(id: typeof ids[number] | typeof secondary[number], inMenu = false) {
    const label = id === 'learn' ? (ru ? 'Курсы' : 'Курстар')
      : id === 'books' ? (ru ? 'Книги' : 'Кітаптар')
      : id === 'studio' ? (ru ? 'Лаборатории' : 'Зертханалар')
      : id === 'community' ? (ru ? 'Компоненты' : 'Компоненттер')
      : id === 'projects' && compact ? (ru ? 'Работы' : 'Жобалар')
      : id === 'projects' && full ? (ru ? 'Мои работы' : 'Жобаларым') : t[id];
    const hint = inMenu ? menuHints[id] : undefined;
    const hintId = 'v1-more-hint-' + id;
    const action = id === 'learn' ? props.onLearning : id === 'studio' ? props.onStudio
      : id === 'community' ? props.onCommunity : id === 'books' ? () => { window.location.hash = '#learn/reading'; } : () => navigate(id);
    return <button key={id} type="button" data-section={id} aria-current={id === current ? 'page' : undefined}
      aria-label={hint ? label : undefined} aria-describedby={hint ? hintId : undefined}
      onClick={() => { if (inMenu) closeMore(); action?.(); }}>
      <span aria-hidden="true" className="v1-symbol"/>
      <span className="v1-destination-copy"><span>{label}</span>{hint && <small id={hintId}>{hint}</small>}</span>
    </button>;
  }
  const moreLabel = collapsed ? (ru ? 'Разделы' : 'Бөлімдер') : (ru ? 'Ещё' : 'Тағы');
  return <nav ref={nav} className={compact ? 'v1-nav v1-touch-nav' : 'v1-nav'} data-packed={collapsed || undefined} aria-label={t.nav}>
    {!collapsed && ids.map(id => destination(id))}
    {full && <>
      <button ref={more} type="button" data-v1-more="" data-current={(!collapsed && secondaryActive) || undefined}
        aria-current={!collapsed && secondaryActive && !expanded ? 'page' : undefined}
        aria-label={collapsed ? undefined : ru ? 'Ещё: другие разделы' : 'Тағы: басқа бөлімдер'}
        aria-haspopup="dialog" aria-expanded={expanded} aria-controls="v1-more-dialog"
        onClick={() => { dialog.current?.showModal(); setExpanded(true); }}>
        <span className="v1-more-icon" aria-hidden="true">•••</span>{moreLabel}
      </button>
      <dialog id="v1-more-dialog" ref={dialog} className="v1-destinations" aria-labelledby="v1-more-label"
        onClose={() => { if (!dialog.current?.open) setExpanded(false); }}
        onCancel={e => { e.preventDefault(); closeMore(true); }}>
        <div><h2 id="v1-more-label">{collapsed ? moreLabel : t.nav}</h2>
          <button type="button" className="v1-btn" onClick={() => closeMore(true)}>{t.close}</button>
        </div>
        {collapsed && ids.map(id => destination(id, true))}
        {!compact && platform === 'web' && (['atlas','projects'] as const).map(id => destination(id, true))}
        {secondary.map(id => destination(id, true))}
        {collapsed ? <ShellUtilities {...props} before={()=>closeMore(true)}/>
          : platform === 'web' && props.onAccount && <button type="button" data-v1-utility="family" onClick={()=>{closeMore(true);props.onFamily();}}>{t.family}</button>}
      </dialog>
    </>}
  </nav>;
}

export function V1Shell(props: ShellProps) {
  const { platform, section, mode, lang, navigate, onSettings, onFamily, mainRef, children } = props;
  const t = words[lang];
  const [packed,changePacking] = useState(false);
  return <div className="v1-shell" data-platform={platform} data-accounts={props.onAccount?'':undefined} data-help-mode={mode} data-section={section}
    data-packed-navigation={(!props.workbench && packed) || undefined} data-studio-workbench={props.workbench || undefined} lang={lang}>
    <button className="v1-skip" type="button" onClick={() => document.getElementById('main')?.focus()}>{t.skip}</button>
    {!props.workbench && <>
      <header className="v1-top">
        <button type="button" className="v1-brand" aria-label={'BAĞYT, '+t.home.toLowerCase()} onClick={()=>navigate('home')}>BAĞYT</button>
        <Search platform={props.platform} lang={lang} projects={props.projects} loadSearchProjects={props.loadSearchProjects} navigate={navigate} onSelectNode={props.onSelectNode} onStudio={props.onStudio} />
        {!packed && <ShellUtilities lang={lang} section={section} onFamily={onFamily} onSettings={onSettings} {...(props.onAccount?{account:props.account??'',onAccount:props.onAccount}:{})}/>}
        <span id="compact-guide-target"/>
        <SnowCap seed={4} size={.8} under/><Garland/>
      </header>
      <div className="v1-rail">
        <Destinations {...props} packed={packed} changePacking={changePacking}/>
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
