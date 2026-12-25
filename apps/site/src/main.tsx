/// <reference types="vite/client" />
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { lightDistances, type LightDistance } from '@bagyt/journeys/light-launch';
import type { EarthState } from '@bagyt/journeys/earth-model';
import { readEarthLaunch } from '@bagyt/journeys/earth-launch';
import { focusSiteReturn, rememberSiteAction, siteActionFor } from './action-return';
import { copy, counts } from './content';
import { OneShift, RoadOn, Shifts } from './home';
import { editorBase, editorLink, pageFrom, pageLink, preferences, projects, root, sections, type Destination, type Language, type Page, type Project } from './links';
import { directory, families, ages, type Family } from './directory';
import { chapters, destination, tour } from './tour';
import { ConveyorExhibit } from './conveyor-exhibit';
import { LightExhibit } from './light-exhibit';
import { focusSiteSection } from './site-section-focus';
import { SiteSectionMast } from './site-section-mast';
import canyon from '../../../ui/media/charyn.webp';
import { apollo17 } from '../../../ui/media/apollo17';
import lessonsCover from '../../../packages/workspace/src/media/home/book-cover.webp';
import atlasCover from '../../../packages/workspace/src/media/home/launch-cover.webp';
import workshopCover from '../../../packages/workspace/src/media/home/design.webp';
import { Garland, WinterButton } from '../../../packages/workspace/src/winter';
import '../../../ui/theme.css';
import './site.css';
import './site-a9.css';
import './site-interior.css';

const initial = preferences(location.search);
const page = pageFrom(location.pathname);
const configuredEditor = import.meta.env.VITE_BAGYT_WEB_URL;
const previewOrigin = configuredEditor === './app/' ? location.origin : import.meta.env.VITE_BAGYT_PREVIEW_WEB_ORIGIN;
// A deployed shell without both build pins must not open localhost on a child's
// device. URL credentials or hints are never copied from location.
const editor = editorBase(location.hostname, configuredEditor, previewOrigin, location.origin);

function WebAction({ lang, route, label, contextual = false, plain = false, hint, depth, earth }: {
  lang: Language; route: Destination; label: string; contextual?: boolean; plain?: boolean; hint?: string; depth?: LightDistance; earth?: EarthState;
}) {
  const href = editorLink(editor, lang, route, contextual, depth, earth, previewOrigin);
  return href ? (
    <a className={plain ? 'plain-link' : 'action'} href={href} referrerPolicy="no-referrer" data-site-web-action>
      <span className="site-action-label">{label}</span>{hint && <span className="sr-only">: {hint}</span>}
    </a>
  ) : <p role="status">{copy[lang].unavailable}</p>;
}

function Header({ lang, change, href }: { lang: Language; change: (lang: Language) => void; href: Inside }) {
  const t = copy[lang];
  const [expanded, toggle] = useState(()=>!!siteActionFor('header-nav'));
  const menu = useRef<HTMLButtonElement>(null);
  return (
    <header className="frame header" onKeyDown={event => {
      if (event.key === 'Escape' && expanded) { toggle(false); menu.current?.focus(); }
    }}>
      <a className="wordmark" aria-label={'BAĞYT · ' + t.home} href={page === 'home' ? '#top' : href('home')}>BAĞYT</a>
      <button ref={menu} type="button" className="menu-toggle" aria-controls="site-sections"
        aria-expanded={expanded} onClick={() => toggle(!expanded)}>{expanded ? t.close : t.menu}</button>
      <nav id="site-sections" data-site-action-scope="header-nav" aria-label={t.nav} data-expanded={expanded} onClick={() => toggle(false)}>
        {(['how-it-works', 'features', 'downloads', 'support'] as const).map(key =>
          <a key={key} href={href(key)} aria-current={page === key ? 'page' : undefined}>{label(lang, key)}</a>)}
        <WebAction lang={lang} route="home" label={t.open} plain/>
      </nav>
      <div className="languages" role="group" aria-label={t.language}>
        <button type="button" lang="kk" aria-label="Қазақша" aria-pressed={lang === 'kk'} onClick={() => change('kk')}>Қаз</button>
        <button type="button" lang="ru" aria-label="Русский" aria-pressed={lang === 'ru'} onClick={() => change('ru')}>Рус</button>
      </div>
      <WinterButton lang={lang}/>
      <WebAction lang={lang} route="home" label={t.open}/>
    </header>
  );
}

function Photograph({ lang }: { lang: Language }) {
  const t = copy[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const source = <>
    {t.credit}: <a href="https://commons.wikimedia.org/wiki/File:Kazakhstan,_Charyn_Canyon.jpg" referrerPolicy="no-referrer">kalpaktravel, 2019</a>
    {' · '}<a href="https://creativecommons.org/licenses/by/2.0/" referrerPolicy="no-referrer">CC BY 2.0</a>. {t.resize}
  </>;
  return (
    <figure>
      <button className="field-photo" type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <img src={canyon} alt={t.photo} width={1280} height={960} loading="lazy" decoding="async"/>
        <span>{t.zoom}<span aria-hidden="true">↗</span></span>
      </button>
      <figcaption><strong>{t.place}, {t.country}</strong><span>{source}</span></figcaption>
      <dialog ref={dialog} aria-label={t.place}>
        <div><strong>{t.place}</strong><button type="button" onClick={() => dialog.current?.close()}>{t.dismiss} ×</button></div>
        <img src={canyon} alt={t.photo} width={1280} height={960} loading="lazy" decoding="async"/>
        <small>{source}</small>
      </dialog>
    </figure>
  );
}

// Material UI Marketing Page / Features: one choice, compact mobile controls,
// full explanations on large screens. Only the guide editor receives the photo.
function FieldStudy({ lang, project, choose }: {lang: Language; project: Project; choose: (value: Project) => void}) {
  const t = copy[lang];
  const story = t.stories[project];
  return (
    <section id="idea" className="frame field" aria-labelledby="pick" tabIndex={-1}>
      <Photograph lang={lang}/>
      <div className="study">
        <h2 id="pick">{t.pick}</h2>
        <div className="choices" role="group" aria-label={t.choose}>
          {projects.map(key => <button key={key} type="button" aria-controls="decision"
            aria-pressed={project === key} onClick={() => choose(key)}>{t.stories[key].role}</button>)}
        </div>
        <div id="decision">
          <div key={project} className="decision-copy">
            <p className="field-name">{story.field}</p>
            <h3>{story.prompt}</h3>
            <p>{story.lesson}</p>
          </div>
          <div className="sr-only" role="status">{story.field}. {story.prompt}</div>
          <WebAction lang={lang} route={project} label={story.launch} contextual />
          <details key={project + '-outside'}>
            <summary>{t.beyond}</summary><p>{story.outside}</p>
          </details>
        </div>
      </div>
    </section>
  );
}

// One selected feature, its real screen and a destination in the product.
// Screens are local, made in isolated Web sessions by tests/capture.cjs.
function ProductTour({lang}: {lang: Language}) {
  const t = tour[lang];
  const returned=siteActionFor('tour');
  const [choice, select] = useState<(typeof chapters)[number]>(()=>chapters.find(id=>id===returned?.view)??'light');
  const [depth, setDepth] = useState<LightDistance>(()=>returned&&new URL(returned.href,location.origin).searchParams.get('depth')==='40'?40:60);
  const [name, title, body, alt, action] = t.steps[choice];
  const closer = choice === 'light' && depth === 40;
  const url = root + 'workspaces/' + lang + '-' + (closer ? 'near' : choice) + '.png';
  return <section className="tour" id="workspaces" data-site-action-scope="tour" data-site-action-view={choice} data-visual-anchor="TOUR-001 WEB-TRAILER-001" tabIndex={-1} aria-labelledby="tour-title">
    <h2 id="tour-title">{t.title}</h2>
    <div className="tour-launch" role="group" aria-label={t.jump}>
      {chapters.map(id => <button key={id} type="button" data-screen={id}
        aria-pressed={choice===id} aria-controls="tour-work" onClick={()=>select(id)}>{t.steps[id][0]}</button>)}
    </div>
    <div id="tour-work" data-screen-open={choice}>
      <div className="tour-copy">
        <div aria-live="polite" aria-atomic="true"><h3>{title}</h3><p>{body}</p></div>
        {choice==='light' && <div className="tour-compare" role="group" aria-label={t.compare}>
          <p>{t.compare}</p>
          <div>{lightDistances.map(value => <button key={value} type="button"
            aria-pressed={value===depth} onClick={()=>setDepth(value)}>{value} см</button>)}</div>
          <output>{t.width}: <strong>{closer ? 48 : 32} см</strong></output>
        </div>}
        <WebAction lang={lang} route={destination[choice]} contextual={choice==='guide'}
          depth={choice==='light' ? depth : undefined} label={choice==='light' ? action+' · '+depth+' см' : action}/>
      </div>
      <Capture lang={lang} name={name} src={url} alt={closer ? t.alternate : alt} caption={t.capture} width={1280} height={900}/>
    </div>
  </section>;
}

function Capture({lang,name,src,alt,caption,width,height}: {
  lang: Language; name:string; src:string; alt:string; caption:string; width:number; height:number;
}) {
  const t = tour[lang];
  const [full, setFull] = useState(false);
  const zoom = useRef<HTMLDialogElement>(null);
  const open = () => {setFull(false); zoom.current?.showModal()};
  const image = <img key={src} src={src} width={width} height={height} loading="lazy" alt={alt}/>;
  return <>
    <div className="tour-capture">
      <button type="button" aria-haspopup="dialog" aria-label={t.zoom + ': ' + name} onClick={open}>{image}</button>
      <div><span>{caption}</span><button type="button" aria-haspopup="dialog" onClick={open}>{t.zoom} ↗</button></div>
    </div>
    <dialog ref={zoom} className="tour-lightbox" aria-label={caption}>
      <div><button type="button" onClick={()=>setFull(value=>!value)}>{full ? t.fit : t.actual}</button>
        <button type="button" onClick={()=>zoom.current?.close()}>{copy[lang].dismiss} ×</button></div>
      <section tabIndex={0} aria-label={name} data-actual={full}>{image}</section>
    </dialog>
  </>;
}

// Do not fetch the renderer or its map until the visitor opts in. If a cached
// HTML file points to a retired chunk, the photo and Atlas link still work.
const SiteEarth = lazy(() => import('@bagyt/journeys/earth')
  .then(({ExploreEarth}) => ({default: ExploreEarth}))
  .catch(() => ({default: ({lang}: {lang:Language}) => <p role="status">{copy[lang].earth.failed}</p>})));

function EarthStudy({lang}: {lang:Language}) {
  const t = copy[lang].earth;
  const returned=siteActionFor('earth');
  const [view, setView] = useState<'photo' | 'model'>(()=>returned?.view==='photo'?'photo':'model');
  const [modelNear, setModelNear] = useState(()=>returned?.view==='model');
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = scene.current;
    if (!target || modelNear) return;
    if (typeof IntersectionObserver !== 'function') { setModelNear(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setModelNear(true); observer.disconnect(); }
    }, { rootMargin: '180px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [modelNear]);
  const [earthState, setEarthState] = useState<EarthState|undefined>(()=>returned&&readEarthLaunch(new URL(returned.href,location.origin)));
  const [selected, select] = useState<keyof typeof t.questions | null>(()=>
    (['reading','orbit','sky','year'] as const).find(value=>value===returned?.choice)??null);
  return <section className="earth-study frame" id="earth" data-site-action-scope="earth" data-site-action-view={view}
    data-site-action-choice={selected??undefined} tabIndex={-1} aria-labelledby="earth-title">
    <header>
      <p>{t.topic}</p><h2 id="earth-title">{t.title}</h2>
      <p>{t.experiment}</p>
    </header>
    <div className="earth-source">
      <div className="earth-switch" role="group" aria-label={t.choose}>
        {(['model','photo'] as const).map(key=><button type="button" key={key}
          aria-pressed={view===key} aria-controls="earth-view" data-earth-view={key}
          onClick={()=>{setView(key); if(key==='model')setModelNear(true);}}>{t[key]}</button>)}
      </div>
      <div id="earth-view" ref={scene}>
        {view==='model' ? (modelNear ? <Suspense fallback={<p role="status">{t.loading}</p>}>
          <SiteEarth lang={lang} initial="motion" initialState={earthState} onStateChange={setEarthState} compact/>
        </Suspense> : <p role="status">{t.loading}</p>) : <figure className="earth-archive">
          <img loading="lazy" src={apollo17.src} width={apollo17.width} height={apollo17.height} alt={apollo17.alt[lang]}/>
          <figcaption>{t.caption}
            <span className="earth-archive-links">
              <a href={apollo17.src} target="_blank" rel="noreferrer" data-earth-original>{lang==='ru'?'Оригинал фото':'Фотосуреттің түпнұсқасы'}</a>
              <a referrerPolicy="no-referrer" href={apollo17.source}>{t.source}: {apollo17.credit}</a>
            </span>
          </figcaption>
        </figure>}
      </div>
    </div>
    <div className="earth-routes">
      <WebAction lang={lang} route={view==='model' ? 'seasons' : 'earth'} earth={view==='model' ? earthState : undefined} label={view==='model' ? t.seasons : t.launch}/>
      {(['reading','orbit','sky','year'] as const).map(route=>{
        const [question, explanation, action] = t.questions[route];
        const shown = selected===route;
        return <div key={route} className="inquiry">
          <h3><button type="button" aria-expanded={shown} aria-controls={'answer-'+route}
            onClick={()=>select(shown ? null : route)}>{question}<span aria-hidden="true">{shown?'−':'+'}</span></button></h3>
          <div id={'answer-'+route} hidden={!shown}>
            <p>{explanation}</p>
            <WebAction lang={lang} route={route} label={action!} plain/>
          </div>
        </div>;
      })}
      <WebAction lang={lang} route="space" label={t.area} plain/>
    </div>
  </section>;
}

const devices = ['web','arch','mobile'] as const;
function Devices({lang,href}:{lang:Language;href:Inside}) {
  const [device,select] = useState<typeof devices[number]>(()=>devices.find(value=>value===siteActionFor('devices')?.view)??(matchMedia('(max-width: 540px)').matches?'mobile':'arch'));
  const t = directory[lang];
  const [name,body,alt] = t.devices[device];
  const narrow = device==='mobile';
  const native = device==='arch';
  const file = native ? 'arch-plan' : lang + (narrow?'-narrow':'-plan');
  return <section className="devices" id="platforms" data-section-focus tabIndex={-1} data-site-action-scope="devices" data-site-action-view={device} aria-label={t.devices.title} data-device={device}>
    <div>
      <div role="group" aria-label={t.devices.title}>
        {devices.map(key=><button type="button" key={key} aria-pressed={key===device}
          aria-controls="screen-story" onClick={()=>select(key)}>{t.devices[key][0]}</button>)}
      </div>
      <p aria-live="polite" id="screen-story">{body}</p>
      {native ? <a className="plain-link" href={href('downloads')}>{t.downloads} →</a>
        : <WebAction lang={lang} route={narrow?'projects':'plan'} label={tour[lang].steps[narrow?'projects':'plan'][4]} plain/>}
    </div>
    <Capture lang={lang} name={name} src={root+'workspaces/'+file+'.png'} alt={alt}
      caption={native ? 'Arch Linux · RU · 1280 × 800' : narrow ? 'Web · 390 × 844' : 'Web · 1280 × 900'}
      width={narrow ? 390 : 1280} height={native ? 800 : narrow ? 844 : 900}/>
  </section>;
}

function Home({ lang, href }: { lang: Language; href: Inside }) {
  const t = copy[lang];
  const go = (route: Destination) => editorLink(editor, lang, route, false, undefined, undefined, previewOrigin);
  return (
    <>
      <Shifts lang={lang} go={go}/>
      <OneShift lang={lang} go={go}/>
      <RoadOn lang={lang}/>
      <section className="frame site-product-path editorial-path" data-visual-anchor="WEB-HERO-001 MOTION-001" aria-labelledby="site-paths">
        <div>
          <h2 id="site-paths">{lang==='ru'?'Зацепило? Разберись, как это устроено':'Қызықтырды ма? Қалай жұмыс істейтінін түсін'}</h2>
          <p>{lang==='ru'?`${counts.courses} курсов, ${counts.lessons} коротких урока, ${counts.tasks} задание. Модели можно крутить и ломать, ответ проверяется сразу.`:`${counts.courses} курс, ${counts.lessons} қысқа сабақ, ${counts.tasks} тапсырма. Модельдерді бұрап, бүлдіріп көруге болады, жауап бірден тексеріледі.`}</p>
        </div>
        <ol>
          <li><img src={lessonsCover} alt="" width="600" height="400" loading="lazy"/><b>{lang==='ru'?'Разберись в принципе':'Қағиданы түсін'}</b><WebAction lang={lang} route="learn" label={lang==='ru'?'Уроки':'Сабақтар'} plain/></li>
          <li><img src={atlasCover} alt="" width="600" height="400" loading="lazy"/><b>{lang==='ru'?'Проверь идею на модели':'Идеяны модельде тексер'}</b><WebAction lang={lang} route="atlas" label={lang==='ru'?'Атлас':'Атлас'} plain/></li>
          <li><img src={workshopCover} alt="" width="600" height="400" loading="lazy"/><b>{lang==='ru'?'Собери и сохрани проект':'Жоба құрастыр және сақта'}</b><WebAction lang={lang} route="workshop" label={lang==='ru'?'Мастерская':'Шеберхана'} plain/></li>
        </ol>
      </section>
      <header className="frame hands-on"><h2>{lang==='ru'?'Попробуй прямо здесь':'Осы жерде байқап көр'}</h2>
        <p>{lang==='ru'?'Два опыта из уроков. Сначала угадай, что получится, потом двигай.':'Сабақтардан екі тәжірибе. Алдымен не болатынын болжа, содан кейін жылжыт.'}</p></header>
      <LightExhibit lang={lang} action={<WebAction lang={lang} route="learn/stellar-distance"
        label={lang==='ru'?'Открыть урок':'Сабақты ашу'}/>}/>
      <section className="site-hero site-mechanics" data-site-editorial="exhibit" aria-label={lang==='ru'?'Следующий зал: механика':'Келесі зал: механика'}>
        <ConveyorExhibit lang={lang}/>
        <div className="frame" data-site-handoff="conveyor">
          <WebAction lang={lang} route="learn/conveyor-motion" label={lang==='ru'?'Урок о движении':'Қозғалыс туралы сабақ'} plain/>
          <WebAction lang={lang} route="create/cover" label={lang==='ru'?'Сделать обложку':'Мұқаба жасау'} plain/>
        </div>
      </section>
      <section id="studio-preview" className="frame site-studio-section" aria-labelledby="site-studio-title">
        <div>
          <h2 id="site-studio-title">{lang==='ru'?'Собери и проверь инженерную сцену':'Инженерлік көріністі жинап, тексер'}</h2>
          <p>{lang==='ru'?'Расставь детали, настрой параметры и проверь, как движется груз. Дерево объектов и свойства помогают понять, что происходит в сцене.':'Бөлшектерді орналастыр, параметрлерін бапта және жүктің қалай қозғалатынын тексер. Нысандар ағашы мен қасиеттері көріністегі өзгерістерді түсінуге көмектеседі.'}</p>
          <div className="entry">
            <WebAction lang={lang} route="studio/engineering/scene" label={lang==='ru'?'Собрать сцену':'Көрініс құрастыру'}/>
            <WebAction lang={lang} route="learn/conveyor-motion" label={lang==='ru'?'Пример из урока':'Сабақтағы мысал'} plain/>
          </div>
          <p className="site-studio-notice">{lang==='ru'?'Сцена откроется в браузере. Для редактирования удобнее большой экран.':'Көрініс браузерде ашылады. Үлкен экранда өңдеу ыңғайлы.'} <a href={href('downloads')}>{lang==='ru'?'Установка Studio':'Studio орнату'}</a></p>
        </div>
        <figure className="site-hero-figure">
          <img src={`${root}workspaces/${lang}-engineering.webp`} loading="lazy" decoding="async" width="1440" height="900"
            alt={lang==='ru'?'Два конвейера, датчик и приёмник в рабочей сцене с деревом объектов и инспектором':'Нысандар ағашы мен инспекторы бар жұмыс көрінісіндегі екі конвейер, датчик және қабылдағыш'}/>
          <figcaption><b>{lang==='ru'?'Пример из урока о движении':'Қозғалыс сабағындағы мысал'}</b><span>{lang==='ru'?'Снято в BAĞYT':'BAĞYT ішінен алынған'}</span></figcaption>
        </figure>
      </section>
      <section className="frame entry-examples" aria-labelledby="site-examples">
        <h2 id="site-examples">{t.studyExamples}</h2>
        <div className="story-entries">
            <div data-site-story="flagship"><WebAction lang={lang} route="space"
              label={lang==='ru'?'Космос: от вопроса к наблюдению':'Ғарыш: сұрақтан бақылауға дейін'} plain/></div>
            <a className="plain-link" data-site-story="earth" href={href('features') + '#earth'}>{t.daylight}<span aria-hidden="true">→</span></a>
            <div data-site-story="charyn"><WebAction lang={lang} route="charyn" label={t.verify} plain/></div>
            <div data-site-story="lunar"><WebAction lang={lang} route="lunar"
              label={lang==='ru'?'Лунная лаборатория':'Ай зертханасы'} plain/></div>
        </div>
      </section>
      <section id="family" className="frame split" aria-labelledby="family-title" tabIndex={-1}>
        <div>
          <p className="field-name">{t.family}</p>
          <h2 id="family-title">{t.familyTitle}</h2>
          <p>{t.familyBody}</p>
          <p><a className="preview-note" href={href('legal')}>{t.guest}. {t.privacy}</a></p>
          <a className="plain-link" href={href('parents')}>{label(lang,'parents')} →</a>
        </div>
        <div className="answers">
          {t.answers.map(([question, answer], index) =>
            <details key={index}><summary>{question}</summary><p>{answer}</p></details>
          )}
        </div>
      </section>
      <Suspense fallback={null}><InstallStrip lang={lang} href={href('downloads')}/></Suspense>
    </>
  );
}

const Downloads = lazy(() => import('./downloads'));
const InstallStrip = lazy(() => import('./downloads').then(m => ({ default: m.InstallStrip })));

type Inside = (page: Page) => string;
type DetailPage = Exclude<ReturnType<typeof pageFrom>, 'home' | 'downloads'>;

function label(lang: Language, page: Page | 'missing') {
  return page === 'home' ? copy[lang].home : page === 'downloads' ? directory[lang].downloads : directory[lang].intro[page][0];
}

// micro:bit Make it: code it: expose the medium before the click; a filter
// and a free text query intersect. No search terms go to the URL or network.
function Activities({ lang }: { lang: Language }) {
  const t = directory[lang];
  const [filter, pick] = useState<'all' | 'tools' | 'model' | 'paper'>('all');
  const [query, setQuery] = useState('');
  const normalize = (value: string) => value.normalize('NFC').toLocaleLowerCase(lang).replace(/ё/g, 'е');
  const terms = normalize(query).trim().split(/\s+/);
  const results = families.filter(key => {
    if (filter !== 'all' && filter !== medium(key)) return false;
    const haystack = normalize([directory.kk.topics[key], directory.ru.topics[key]].flat().join(' '));
    return terms.every(term => haystack.includes(term));
  });
  return <div className="activity-layout" id="topics" data-section-focus tabIndex={-1}>
    <div className="filters">
      <label htmlFor="find-topic">{t.search}</label>
      <input id="find-topic" type="search" autoComplete="off" maxLength={96} value={query}
        onChange={event => setQuery(event.target.value)} aria-controls="matching"/>
      <div className="choices" role="group" aria-label={label(lang, 'features')}>
        {(['all','tools','model','paper'] as const).map(value =>
          <button type="button" key={value} aria-pressed={filter === value}
            aria-controls="matching" onClick={() => pick(value)}>{t[value]}</button>)}
      </div>
      <div className="tally">
        <span role="status">{t.found} {results.length}</span>
        <button type="button" onClick={() => {setQuery(''); pick('all');}}>{t.clear}</button>
      </div>
    </div>
    <div id="matching">
      {!results.length && <p>{t.none}</p>}
      {results.map(key => {
        const [title, subtitle, description] = t.topics[key];
        return <article key={key} className="subject" data-topic={key}>
          <p className="field-name">{subtitle}</p>
          <h2>{title}</h2><p>{description}</p>
          <div className="tally"><span>{t[medium(key)]}</span>
            <WebAction lang={lang} route={key} label={t.open} hint={title} plain/></div>
        </article>;
      })}
    </div>
  </div>;
}

function medium(key: Family) {
  if (key === 'space') return 'model';
  return key === 'light' || key === 'guide' || key === 'plan' ? 'tools' : 'paper';
}

// GOV.UK pattern for a journey where sequence matters. Keep every step visible
// and actionable; no forced progression, progress tracking or account.
function Walkthrough({ lang }: { lang: Language }) {
  const t = directory[lang];
  const [choice, choose] = useState<'shadows'|'translation'>(()=>siteActionFor('walkthrough')?.view==='translation'?'translation':'shadows');
  const actions = ['atlas','workshop','projects','path'] as const;
  return <div className="reader" id="learning-route" data-section-focus tabIndex={-1}>
    <div className="side-note">
      <div className="choices" role="group" aria-label={t.step}>
        {(['shadows','translation'] as const).map(key => <button type="button" key={key}
          aria-controls="route" aria-pressed={choice === key} onClick={() => choose(key)}>{t.how[key].title}</button>)}
      </div>
      <p>{t.topics[choice === 'shadows' ? 'light' : 'guide'][2]}</p>
    </div>
    <ol id="route" key={choice} className="steps" data-site-action-scope="walkthrough"
      data-site-action-view={choice} aria-label={t.how[choice].title}>
      {t.how[choice].stages.map(([title, text], index) => {
        const section = actions[index]!;
        return <li key={section}>
          <h2>{title}</h2><p>{text}</p>
          <WebAction lang={lang} route={section === 'atlas' ? choice : section} label={t.applications[section][0]} plain/>
        </li>;
      })}
    </ol>
  </div>;
}

function Together({lang}: {lang: Language}) {
  const t = directory[lang];
  const [age, select] = useState<(typeof ages)[number]>(()=>ages.find(value=>value===siteActionFor('parents')?.view)??'6–9');
  const [prompt, action, outside] = t.ages[age];
  return <>
    <div className="reader" id="conversation-options" data-section-focus tabIndex={-1}>
      <div className="side-note">
        <div className="choices" role="group" aria-label={label(lang,'parents')}>{ages.map(key =>
          <button key={key} type="button" aria-pressed={age === key} aria-controls="conversation" onClick={() => select(key)}>{key}</button>)}
        </div>
        <WebAction lang={lang} route="settings" label={t.settings} plain/>
      </div>
      <div className="conversation" id="conversation" data-site-action-scope="parents" data-site-action-view={age} aria-live="polite">
        <h2>{prompt}</h2><p>{action}</p><strong>{t.offscreen}</strong><p>{outside}</p>
        <WebAction lang={lang} route="shadows" label={t.open}/>
      </div>
    </div>
    <div className="notes family-note" id="family-privacy" data-section-focus tabIndex={-1}><h2>{t.legal[3]![0]}</h2><p>{t.legal[3]![1]}</p></div>
  </>;
}

const localIndex: Partial<Record<DetailPage,readonly (readonly [id:string,ru:string,kk:string])[]>> = {
  'how-it-works': [['learning-route','Посмотреть маршрут','Бағытты көру']],
  features: [['topics','Найти занятие','Сабақ табу']],
  apps: [['platforms','Выбрать экран','Экран таңдау'],['workspaces','Открыть обзор','Шолуды ашу']],
  parents: [['conversation-options','Выбрать пример','Мысал таңдау'],['family-privacy','Семейный доступ','Отбасылық қолжетімділік']],
  support: [['support-answers','Найти ответ','Жауап табу']],
  about: [['about-notes','Что лежит в основе','Негізгі қағидалар']],
  legal: [['legal-notes','Условия и права','Шарттар мен құқықтар']],
};

/** Longer things to look into, below the list of topics. */
function MoreToTry({ lang, project, choose }: { lang: Language; project: Project; choose: (value: Project) => void }) {
  const t = copy[lang];
  return <>
      <div className="other-paths">
        <EarthStudy lang={lang}/>
        <div className="frame">
          <h2 id="more">{t.more}</h2>
          <ul className="openings" aria-labelledby="more">
            {(['robot','algorithms','contrast','illustrator','timetable'] as const).map((route,index) => {
              const [name,action] = t.modes[index]!;
              return <li key={route}><span>{name}</span><WebAction lang={lang} route={route} label={action!} plain/></li>;
            })}
          </ul>
          <div className="entry">
            <WebAction lang={lang} route="atlas" label={t.explore}/>
          </div>
        </div>
      </div>
      <FieldStudy lang={lang} project={project} choose={choose}/>
      <div className="frame"><ProductTour lang={lang}/></div>
  </>;
}

function Detail({lang, page, href, project, choose}: {lang: Language; page: DetailPage; href: Inside; project: Project; choose: (value: Project) => void}) {
  const t = directory[lang];
  const [eyebrow, title, deck] = t.intro[page];
  const next: Record<DetailPage, Page> = {'how-it-works':'features', features:'apps', apps:'downloads',
    parents:'legal', support:'downloads', about:'how-it-works', legal:'support', missing:'home'};
  const items=localIndex[page];
  return <><section className="frame detail" data-page={page}>
    <SiteSectionMast lang={lang} eyebrow={eyebrow} title={title} deck={deck}
      destinations={items?.map(([id,ru,kk])=>({id,label:lang==='ru'?ru:kk}))}/>
    {page === 'features' && <Activities lang={lang}/>}
    {page === 'how-it-works' && <Walkthrough lang={lang}/>}
    {page === 'parents' && <Together lang={lang}/>}
    {page === 'apps' && <>
      <Devices lang={lang} href={href}/>
      <ProductTour lang={lang}/>
      <div className="app-destination">
        {sections.map(key=><WebAction key={key} lang={lang} route={key} label={t.applications[key][0]} hint={t.applications[key][1]} plain/>)}
      </div>
      <p className="app-note">{copy[lang].notice}</p>
    </>}
    {page === 'support' && <div className="reader" id="support-answers" data-section-focus tabIndex={-1}>
      <div className="side-note">
        <WebAction lang={lang} route="projects" label={t.applications.projects[0]} plain/>
        <WebAction lang={lang} route="settings" label={t.settings} plain/>
        <a href={href('features')}>{label(lang,'features')}</a>
      </div>
      <div className="answers">{t.help.map(([q, a]) =>
        <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
    </div>}
    {(page === 'legal' || page === 'about') && <div id={page+'-notes'} data-section-focus tabIndex={-1}>
      {t[page].map(([heading,body])=><section className="notes" key={heading}><h2>{heading}</h2><p>{body}</p></section>)}
    </div>}
    {page === 'legal' && <a className="plain-link" href={root + 'credits.txt'}>{copy[lang].credits}</a>}
    <div className="next-page">
      <a href={href(next[page])}>{label(lang, next[page])} <span aria-hidden="true">→</span></a>
    </div>
  </section>
  {page === 'features' && <MoreToTry lang={lang} project={project} choose={choose}/>}</>;
}

function Footer({lang, href}: {lang: Language, href: Inside}) {
  const t = copy[lang];
  const d = directory[lang];
  // Marketing Page Footer: brief brand column with grouped product/help
  // navigation. No newsletter, collection of addresses or social buttons.
  return <footer className="frame" aria-label={d.menu}>
    <div className="foot-notice">
      <a className="wordmark" href={href('home')} aria-label={'BAĞYT · ' + t.home}>BAĞYT</a>
      {page !== 'home' && page !== 'downloads' && page !== 'apps' && page !== 'legal' && <p>{t.notice}</p>}
    </div>
    <div><strong>{d.product}</strong>
      {(['how-it-works','features','apps','downloads'] as const).map(key => <a key={key} href={href(key)}>{label(lang,key)}</a>)}
    </div>
    <div><strong>{d.safety}</strong>
      {(['parents','support','about','legal'] as const).map(key => <a key={key} href={href(key)}>{label(lang,key)}</a>)}
    </div>
    <div className="foot-legal">
      <a href={href('features') + '#idea'}>{d.example}</a>
      <a href={href('home') + '#family'}>{t.family}</a>
      <a href={root + 'credits.txt'}>{t.credits}</a>
    </div>
  </footer>;
}

function Site() {
  const [lang, setLang] = useState<Language>(initial.lang);
  const [project, setProject] = useState<Project>(initial.project);
  const t = copy[lang];
  const href: Inside = key => pageLink(key, lang, project);
  const query = new URL(href('home'), location.origin).search;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = 'BAĞYT · ' + (page === 'home' ? t.title : label(lang,page));
    if (location.search !== query) history.replaceState(null, '', location.pathname + query + location.hash);
  }, [lang, query, t]);
  useEffect(() => {
    focusSiteSection();
    window.addEventListener('hashchange', focusSiteSection);
    return () => window.removeEventListener('hashchange', focusSiteSection);
  }, []);
  useEffect(()=>{
    let stop:undefined|(()=>void);
    const navigate=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
    const revisit=(event:PageTransitionEvent)=>{if(event.persisted){stop?.();stop=focusSiteReturn();}};
    if(navigate?.type==='back_forward')stop=focusSiteReturn();
    window.addEventListener('pageshow',revisit);
    return ()=>{stop?.();window.removeEventListener('pageshow',revisit);};
  },[]);
  return (
    <div id="top" onClickCapture={e=>{
      if(e.defaultPrevented||e.button!==0||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
      const target=e.target;
      if(!(target instanceof Element))return;
      const link=target.closest<HTMLAnchorElement>('a[data-site-web-action]');
      if(link)rememberSiteAction(link);
    }}>
      <a className="skip" href="#content">{t.skip}</a>
      <Header lang={lang} change={setLang} href={href} />
      <div className="wn-line"><Garland/></div>
      <main id="content" data-editorial-home={page==='home'?true:undefined} tabIndex={-1}>
        {page === 'downloads' ? <Suspense fallback={<p className="frame" role="status">{t.availability}…</p>}>
          <Downloads lang={lang} web={editorLink(editor, lang, 'home', false, undefined, undefined, previewOrigin)}/>
        </Suspense>
          : page === 'home' ? <Home lang={lang} href={href} />
          : <Detail page={page} lang={lang} href={href} project={project} choose={setProject} />}
      </main>
      <Footer lang={lang} href={href}/>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Site />);
