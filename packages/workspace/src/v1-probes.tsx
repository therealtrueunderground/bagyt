import {useEffect,useId,useRef,useState} from 'react';
import type {LightDistance} from '@bagyt/journeys/light-launch';
import type {V1AtlasProps} from '@bagyt/journeys';
import {fieldBrief} from '@bagyt/journeys';
import {charynGuideProbe,defaultReadingPace,guideLimits,guideProbe,isGuide,isGuideDraft,readingSeconds} from './guide-model';
import type {Guide,GuideLanguage,GuideStop} from './guide-model';
import {drawStage} from './light-canvas';
import {copy as lighting} from './light-copy';
import {extent,lightProbe,limits,project,screen,validateLightArtifact} from './light-model';
import {useLocalDraft} from './local-draft';
import type {Cutout,LightArtifact} from './light-model';
import './v1-probes.css';

type ProbeProps=Pick<V1AtlasProps,'lang'|'mode'>&{
  tool:'light'|'guide';
  disabled?:boolean;
  context?:'charyn';
  lightDepth?:LightDistance;
  sourceImage?:string;
  onContinue:(artifact:unknown,ack:()=>void)=>void;
};

const labels={
  ru:{
    title:'Попробуй в Атласе', next:'Продолжить в Мастерской', cm:'см', sec:'с',
    light:'Как увеличить тень лодки?',
    guide:'Как объяснить гостю, что такое шаңырақ?',
    move:'Подвинь лодку к лампе или к экрану. Что изменилось?',
    compare:'Сравни тень при 40 и 60 см. Двигай только лодку. Когда тень шире?',
    test:'Сократи расстояние до лампы с 60 до 30 см. Во сколько раз шире стала тень?',
    measure:'Сравни два способа увеличить тень: сдвинуть лодку или изменить её ширину.',
    stage:'Тень лодки между двумя горами', reference:'Запомнить для сравнения',
    saved:'Для сравнения', clear:'Убрать сравнение', display:'До экрана',
    tell:'Скажи своими словами. Что ты попросишь гостя заметить?',
    adapt:'Сравни обе версии. Как помочь гостю представить форму, не потеряв название?',
    edit:'Попробуй написать одну версию через образ, вторую через объяснение. Прочти обе вслух.',
    note:'Какой образ важно сохранить?', invalid:'Проверь текст: есть неподдерживаемый символ.',
    pace:'Примерное время без пауз при темпе '+defaultReadingPace+' слов в минуту.',
    empty:'Без текста', switch:'Другой язык'
  },
  kk:{
    title:'Атласта байқап көр', next:'Шеберханада жалғастыру', cm:'см', sec:'с',
    light:'Қайықтың көлеңкесін қалай үлкейтуге болады?',
    guide:'Қонаққа шаңырақты қалай сипаттар едің?',
    move:'Қайықты шамға не экранға жақындат. Не өзгерді?',
    // kk_review_pending: wording for the two-distance comparison.
    compare:'40 см және 60 см қашықтықтағы көлеңкені салыстыр. Тек қайықты жылжыт. Қай кезде көлеңке кеңірек?',
    test:'Қайық пен шамның арасын 60 см-ден 30 см-ге дейін қысқарт. Көлеңкенің ені неше есе артты?',
    measure:'Көлеңкені үлкейтудің екі жолын салыстыр: қайықты жылжыт немесе енін өзгерт.',
    stage:'Екі таудың арасындағы қайықтың көлеңкесі', reference:'Салыстыру үшін есте сақтау',
    saved:'Салыстыру үшін', clear:'Салыстыруды тоқтату', display:'Экранға дейін',
    tell:'Өз сөзіңмен айтып көр. Қонақтың назарын неге аударар едің?',
    adapt:'Екі нұсқаны салыстыр. Атауын сақтап, пішінін қонаққа қалай елестетуге болады?',
    edit:'Бір нұсқада теңеу қолдан, екіншісінде түсіндіріп көр. Екеуін де дауыстап оқы.',
    note:'Қандай бейнені сақтап қалғың келеді?', invalid:'Мәтінді тексер: қолдау көрсетілмейтін таңба бар.',
    pace:'Минутына '+defaultReadingPace+' сөзден оқығанда, кідіріссіз кететін шамамен уақыт.',
    empty:'Мәтін жоқ', switch:'Басқа тіл'
  }
};

const names={ru:'Русский',kk:'Қазақша'};

export function V1Probe(props:ProbeProps) {
  const {tool,lang,mode,context,sourceImage}=props;
  const t=labels[lang];
  const brief=tool==='guide'&&context==='charyn'?fieldBrief(lang,'guide'):undefined;
  return <section className="v1-probe" data-probe={tool} data-depth={mode} aria-label={brief?.question??t[tool]}>
    <header><span>{t.title}</span><h2>{brief?.question??t[tool]}</h2></header>
    {brief&&sourceImage&&<details className="probe-source"><summary>{brief.title}</summary><img src={sourceImage} alt={brief.alt} width="1280" height="960"/>
     <small>{brief.credit} <a href={brief.licenseUrl} target="_blank" rel="noreferrer noopener">CC BY 2.0</a></small></details>}
    {tool==='light'?<LightTrial {...props}/>:<GuideTrial {...props}/>}
  </section>;
}

// A full workshop can be empty or have many stops. These trials specifically
// address a boat and a single stop; never truncate an unfamiliar full project.
function lightTrialDraft(value:unknown):value is LightArtifact {
  return validateLightArtifact(value) && value.scene.pieces.at(-1)?.shape==='boat' &&
    (!value.before || value.before.pieces.at(-1)?.shape==='boat');
}
function guideTrialDraft(value:unknown):value is Guide {
  return isGuideDraft(value) && value.stops.length===1;
}

function LightTrial({lang,mode,onContinue,disabled,lightDepth}:ProbeProps) {
  const [seed]=useState(()=>lightProbe(lightDepth));
  const journal=useLocalDraft('atlas:light','light',seed,lightTrialDraft);
  const work=journal.draft?.value??seed;
  const [fromTour]=useState(lightDepth!==undefined);
  const depthControl=useRef<HTMLInputElement>(null);
  const measurement=useId();
  const {scene,before}=work;
  const boat=scene.pieces.at(-1)!;
  const shadow=project(scene.lamp,boat);
  const previous=before && project(before.lamp,before.pieces.at(-1)!);
  const canvas=useRef<HTMLCanvasElement>(null);
  const [unavailable,setUnavailable]=useState(false);
  const t=labels[lang], c=lighting[lang];
  const guided=mode==='guided', studio=mode==='studio';
  const cm=(n:number)=>new Intl.NumberFormat(lang,{maximumFractionDigits:1}).format(n)+' '+t.cm;
  useEffect(()=>{
    try {
      const context=canvas.current?.getContext('2d');
      if (!context) {setUnavailable(true);return;}
      drawStage(context,scene,-1);
    } catch {setUnavailable(true);}
  },[scene]);

  useEffect(()=>{
    // A direct comparison link targets the trial, not the blank-project action.
    // Never take focus back from someone who has already started navigating.
    const slider=depthControl.current;
    if(journal.pending||!fromTour||!slider||document.activeElement!==document.body)return;
    const arriving=(performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined)?.type==='back_forward';
    if(window.scrollY!==0&&!arriving)return;
    if(!arriving)canvas.current?.scrollIntoView({block:'center'});
    slider.scrollIntoView({block:'nearest'});
    slider.focus({preventScroll:true});
  },[fromTour,journal.pending]);

  const move=(delta:Partial<Pick<Cutout,'z'|'width'>>)=>{
    const pieces=[...scene.pieces.slice(0,-1),{...boat,...delta}];
    journal.edit({...work,scene:{...scene,pieces}});
  };

  return <>
    {journal.notice(lang)}
    <p>{guided?t.move:studio?t.measure:fromTour?t.compare:t.test}</p>
    {unavailable?<p role="status">{c.unavailable}</p>:<canvas ref={canvas} width={960} height={540}
      role="img" aria-label={t.stage+' · '+c.shade+': '+cm(shadow.width)} data-probe-stage/>}
    <div className="probe-measure" id={measurement}>
      <span>{c.shade}</span><output data-probe-width>{cm(shadow.width)}</output>
    </div>
    {extent(shadow)!=='inside'&&<p>{c.off}</p>}
    <label className="probe-axis">
      <span>{c.depth} · {cm(boat.z)}</span>
      <input ref={depthControl} type="range" aria-describedby={measurement} data-probe-distance disabled={journal.pending} min={limits.near} max={limits.far} value={boat.z}
        aria-label={c.depth} aria-valuetext={cm(boat.z)} onChange={e=>move({z:e.target.valueAsNumber})}/>
    </label>
    <div className="probe-ends">
      <button type="button" disabled={journal.pending||boat.z===limits.near}
        onClick={()=>move({z:Math.max(limits.near,boat.z-10)})}>{c.light}</button>
      <button type="button" disabled={journal.pending||boat.z===limits.far}
        onClick={()=>move({z:Math.min(limits.far,boat.z+10)})}>{c.wall}</button>
    </div>
    {studio&&<label className="probe-axis">
      <span>{c.size} · {cm(boat.width)}</span>
      <input type="range" data-probe-size disabled={journal.pending} min={limits.minWidth} max={limits.maxWidth} value={boat.width}
        aria-label={c.size} aria-valuetext={cm(boat.width)} onChange={e=>move({width:e.target.valueAsNumber})}/>
    </label>}
    {studio&&<p className="probe-aside">{t.display}: {cm(screen.z)}. {c.shade}: {boat.width} × {screen.z} ÷ {boat.z} ≈ {cm(shadow.width)}</p>}
    {!guided&&<>
      {previous&&<p data-probe-baseline>{t.saved}: {cm(previous.width)}</p>}
      <button type="button" className="v1-btn" data-probe-pin disabled={journal.pending}
        onClick={()=>journal.edit({...work,before:before?null:scene})}>{before?t.clear:t.reference}</button>
    </>}
    <button type="button" className="v1-btn v1-primary" data-probe-continue disabled={disabled||journal.pending} onClick={()=>onContinue(work,journal.acknowledgment())}>{t.next}</button>
  </>;
}

function GuideTrial({lang,mode,onContinue,disabled,context}:ProbeProps) {
  const [seed]=useState(context==='charyn'?charynGuideProbe:guideProbe);
  const journal=useLocalDraft('atlas:guide:'+(context??'shanyraq'),'guide',seed,guideTrialDraft);
  const guide=journal.draft?.value??seed;
  const [other,showOther]=useState(false);
  const t=labels[lang], guided=mode==='guided', studio=mode==='studio';
  const second=lang==='ru'?'kk':'ru';
  const order:GuideLanguage[]=guided?[other?second:lang]:[lang,second];
  const stop=guide.stops[0]!;
  const change=(patch:Partial<GuideStop>)=>journal.edit({...guide,stops:[{...stop,...patch}]});
  const valid=isGuide(guide);
  return <>
    {journal.notice(lang)}
    <p>{context==='charyn'?(lang==='ru'?'Выбери одну деталь снимка и объясни, что увидит гость. Прочитай обе версии вслух.':'Суреттен бір деталь таңда да, қонақ не көретінін түсіндір. Екі нұсқаны да дауыстап оқы.'):guided?t.tell:studio?t.edit:t.adapt}</p>
    {order.map(l=><label key={l} className="probe-script">
      <span><b lang={l}>{names[l]}</b>
        {!guided&&<span data-probe-seconds={l}>{stop[l].trim()?'≈ '+readingSeconds(guide,l)+' '+t.sec:t.empty}</span>}
      </span>
      <textarea lang={l} data-probe-text={l} disabled={journal.pending} maxLength={guideLimits.script} rows={3} value={stop[l]}
        onChange={e=>change({[l]:e.target.value})}/>
    </label>)}
    {guided?<button type="button" className="v1-btn" data-probe-switch
      onClick={()=>showOther(!other)}>{t.switch} · {names[other?lang:second]}</button>:<p className="probe-aside">{t.pace}</p>}
    {studio&&<label className="probe-script">{t.note}
      <textarea rows={2} data-probe-note disabled={journal.pending} value={stop.note} maxLength={guideLimits.note}
        onChange={e=>change({note:e.target.value})}/>
    </label>}
    {!valid&&<p role="alert">{t.invalid}</p>}
    <button type="button" className="v1-btn v1-primary" data-probe-continue disabled={disabled||journal.pending||!valid}
      onClick={()=>onContinue(guide,journal.acknowledgment())}>{t.next}</button>
  </>;
}
