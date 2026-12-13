import {useEffect,useRef,useState} from 'react';
import {useDraftSteps,useLocalDraft} from './local-draft';
import {FirstAction} from './first-action';
import {audiences,defaultReadingPace,emptyGuide,emptyStop,guideLimits,isGuide,isGuideDraft,moveStop,readingCopy,readingSeconds,strategies} from './guide-model';
import type {Guide,GuideLanguage,GuideStop} from './guide-model';
import './guide.css';

type Props = {
  lang:GuideLanguage;
  mode:'guided'|'compare'|'studio';
  artifact:unknown;
  draftSlot:string;
  save:(value:unknown,ack?:()=>void)=>boolean;
  setDirty:(value:boolean)=>void;
  hasBrief?:boolean;
};

const labels = {
  ru:{
    heading:'Сценарий аудиогида',
    guided:'Выбери то, что хочется показать. На что другу посмотреть в первую очередь? Скажи это одной фразой.',
    compare:'Сравни две версии одной прогулки. Что понятно другу, а гостю нужно объяснить?',
    studio:'Собери маршрут как автор. Как переводчик реши, что сохранить дословно, а где изменить образ для слушателя.',
    stop:'Остановка',add:'+ Остановка',limit:'Достигнут предел: 24 остановки.',title:'Что показываем?',untitled:'Без названия',
    up:'Переместить раньше',down:'Переместить позже',remove:'Убрать',cancel:'Отмена',discard:'Отменить правки',
    first:'Как начать рассказ?',lead:'Назови одну деталь, которую слушатель может найти сам. Например: «Видишь след на песке?»',
    coach:'Прочитай фразу вслух. Успеет ли слушатель найти деталь? Дай ему паузу или сократи фразу.',
    estimate:'Эта остановка без пауз, примерно',write:'К тексту',other:'Другой язык',read:'К репетиции',
    confirmRemove:'Убрать эту остановку вместе с обоими текстами и заметкой?',confirmDiscard:'Отменить все правки в сценарии с последнего применения?',
    audience:'Для кого весь маршрут?',family:'Для семьи',friends:'Для друзей',visitors:'Для гостей города',
    hints:{family:'Вспомни знакомую деталь. Что вы заметили вместе?',friends:'Можно ли объяснить это без специального слова?',visitors:'Какой местный образ стоит пояснить тому, кто здесь впервые?'},
    text:'Слова гида',decision:'Решение переводчика',undecided:'Ещё думаю',keep:'Сохранить образ',explain:'Пояснить слово',adapt:'Заменить знакомым примером',
    note:'Какой смысл важно передать и почему?',
    tips:{
      undecided:'Какая важная деталь может исчезнуть, если перевести фразу дословно?',
      keep:'Какую картину увидит слушатель? Поймёт ли он образ без подсказки?',
      explain:'Оставь слово и добавь короткое пояснение, по которому слушатель поймёт его без словаря. Прочитай строку вслух.',
      adapt:'Сравни новый пример с исходным. Какая деталь изменилась? Осталась ли главная мысль?'
    },
    fill:'Дополнить остановку',invalid:'В тексте есть неподдерживаемый символ. Проверь вставленный фрагмент.',
    preview:'Репетиция',info:'Текст для чтения вслух. Без микрофона и записи голоса.',
    missing:'Нет текста на этом языке',gaps:'Пропуски',pace:'Темп чтения, слов в минуту',seconds:'с',timing:'Сравни примерное время чтения без пауз',
    outside:'Прочитай маршрут близкому человеку. Что он представил иначе? Попробуй заменить одну фразу.',
    save:'Применить к проекту',dirty:'Правки ещё не в проекте.',failed:'Не удалось применить. Текст остался в редакторе.',
    unsupported:'Этот формат аудиогида не поддерживается. Запись не изменена.',
    conflict:'Сценарий изменился вне редактора. Скопируй нужный текст перед отменой правок. Перезапись отключена.'
  },
  kk:{
    heading:'Аудиогид сценарийі',
    guided:'Көрсеткің келетін нәрсені таңда. Досың алдымен неге назар аударсын? Бір сөйлеммен айт.',
    compare:'Бір серуеннің екі нұсқасын салыстыр. Досыңа таныс қандай нәрсені қонаққа түсіндіру керек?',
    studio:'Автор ретінде бағыт құрастыр. Аудармашы ретінде қай тұста бейнені сақтау, қай тұста оны тыңдаушыға лайықтап өзгерту керегін шеш.',
    stop:'Аялдама',add:'+ Аялдама',limit:'Ең көбі 24 аялдама қосуға болады.',title:'Нені көрсетеміз?',untitled:'Атаусыз',
    up:'Жоғары жылжыту',down:'Төмен жылжыту',remove:'Алып тастау',cancel:'Бас тарту',discard:'Өзгерістерді қайтару',
    first:'Әңгімені қалай бастаймын?',lead:'Тыңдаушы өзі таба алатын бір белгіні ата. Мысалы: «Құмдағы ізді көрдің бе?»',
    coach:'Сөйлемді дауыстап оқы. Тыңдаушы сол белгіні тауып үлгере ме? Кідіріс жаса немесе сөйлемді қысқарт.',
    estimate:'Осы аялдамадағы мәтінді кідіріссіз оқуға кететін уақыт шамамен',write:'Мәтінге өту',other:'Басқа тіл',read:'Оқып көру',
    confirmRemove:'Осы аялдаманы екі мәтінімен және жазбаңмен бірге алып тастайсың ба?',confirmDiscard:'Сценарийді жобаға соңғы рет енгізгеннен кейінгі өзгерістердің бәрін қайтарасың ба?',
    audience:'Бағыт кімге арналған?',family:'Отбасыма',friends:'Достарыма',visitors:'Қала қонақтарына',
    hints:{family:'Таныс бір нәрсені есіңе түсір. Бірге не байқадыңдар?',friends:'Арнайы терминсіз қалай түсіндірер едің?',visitors:'Мұнда алғаш келген адамға қандай жергілікті ұғымды түсіндіру керек?'},
    text:'Гидтің сөзі',decision:'Аудармашының шешімі',undecided:'Әлі ойланамын',keep:'Бейнені сақтау',explain:'Сөзді түсіндіру',adapt:'Таныс мысалмен алмастыру',
    note:'Қандай мағынаны жеткізу маңызды? Неге?',
    tips:{
      undecided:'Сөйлемді сөзбе-сөз аударсаң, қандай маңызды деталь жоғалуы мүмкін?',
      keep:'Тыңдаушы нені елестетеді? Қосымша түсіндірмесіз бейнені түсіне ме?',
      explain:'Сөзді сақта да, тыңдаушы сөздіксіз түсінетіндей қысқа түсініктеме қос. Сөйлемді дауыстап оқып көр.',
      adapt:'Жаңа мысалды бастапқы нұсқамен салыстыр. Не өзгерді? Негізгі ой сақталды ма?'
    },
    fill:'Аялдамаға мәтін қосу',invalid:'Мәтінде қолдау көрсетілмейтін таңба бар. Енгізген үзіндіні тексер.',
    preview:'Оқып көру',info:'Дауыстап оқуға арналған мәтін. Микрофон қолданылмайды, дауыс жазылмайды.',
    missing:'Бұл тілде мәтін жоқ',gaps:'Мәтіні жоқ аялдама',pace:'Оқу қарқыны, минутына оқылатын сөз саны',seconds:'с',timing:'Үзіліссіз оқу уақытының жуық мәндерін салыстыр',
    outside:'Жақын адамыңа оқып бер. Ол нені басқаша елестетті? Бір сөйлемді өзгертіп көр.',
    save:'Жобаға енгізу',dirty:'Өзгерістер әлі жобаға енгізілмеді.',failed:'Жобаға енгізу мүмкін болмады. Мәтін редакторда қалды.',
    unsupported:'Аудиогидтің бұл пішіміне қолдау жоқ. Жазба өзгертілмеді.',
    conflict:'Сценарий басқа жерде өзгерді. Өзгерістерді қайтармас бұрын керекті мәтінді көшіріп ал. Үстінен жазуға болмайды.'
  }
};
const languages = {kk:'Қазақша',ru:'Русский'};

function GuideLesson({lang,guide,stop,pace,writing,write,rehearse}:{
  lang:GuideLanguage; guide:Guide; stop:GuideStop; pace:number; writing:GuideLanguage;
  write:(language:GuideLanguage)=>void; rehearse:()=>void
}) {
  const t=labels[lang],other=writing==='ru'?'kk':'ru';
  // Timing and rehearsal use the same editorial rules. Never read out cues,
  // substitute another language, or include unrelated stops in this estimate.
  const seconds=readingSeconds({...guide,stops:[stop]},writing,pace);
  return <>
    <p>{seconds?t.coach:t.lead}</p>
    <p role="status" data-guide-estimate>{seconds>0?
      <>{t.estimate} <strong>{seconds} {t.seconds}</strong> ({pace} {lang==='ru'?'слов/мин':'сөз/мин'}).</>:
      <>{languages[writing]} · {t.missing}</>}</p>
    <button type="button" data-guide-write onClick={()=>write(writing)}>{t.write} · {languages[writing]}</button>
    {seconds>0&&<button type="button" data-guide-rehearse onClick={rehearse}>{t.read}</button>}
    <button type="button" data-guide-other onClick={()=>write(other)}>{t.other} · {languages[other]}</button>
  </>
}

export function GuideStudio({lang,mode,artifact,save,setDirty,hasBrief,draftSlot}:Props) {
  const t=labels[lang];
  const guided=mode==='guided';
  const order:GuideLanguage[]=lang==='kk'?['kk','ru']:['ru','kk'];
  const [index,setIndex]=useState(0);
  const [writing,setWriting]=useState(lang);
  const [preview,setPreview]=useState(lang);
  const [pace,setPace]=useState(defaultReadingPace);
  const [jump,setJump]=useState<GuideLanguage|null>(null);
  const scripts=useRef<Partial<Record<GuideLanguage,HTMLTextAreaElement|null>>>({});
  const activeLine=useRef<HTMLLIElement>(null);
  const focusReading=useRef(false);
  useEffect(()=>{
    if(focusReading.current){focusReading.current=false;activeLine.current?.focus();}
  },[preview]);
  useEffect(()=>{
    if(jump){scripts.current[jump]?.focus();setJump(null);}
  },[jump]);
  const [failed,setFailed]=useState(false);
  const [confirm,setConfirm]=useState<'remove'|'discard'|null>(null);
  const titleInput=useRef<HTMLInputElement>(null);
  const strip=useRef<HTMLDivElement>(null);
  const stored=artifact===undefined?emptyGuide():isGuide(artifact)?artifact:null;
  const journal=useLocalDraft(draftSlot,'guide',stored,isGuideDraft);
  const {draft}=journal;
  const guide=draft?.value??stored;
  const steps=useDraftSteps(lang,guide,index,journal.pending||journal.conflict,value=>{
    setConfirm(null);
    setFailed(false);
    setDirty(journal.edit(value));
  },setIndex);
  useEffect(()=>{
    const rail=strip.current;
    const active=rail?.querySelector<HTMLElement>('[aria-pressed=true]');
    if(!rail || !active) return;
    const frame=rail.getBoundingClientRect();
    const item=active.getBoundingClientRect();
    if(item.left<frame.left) rail.scrollLeft+=item.left-frame.left-6;
    else if(item.right>frame.right) rail.scrollLeft+=item.right-frame.right+6;
  },[index,guide?.stops.length]);
  if(!guide) return <p className="guide-studio" role="alert" data-guide-unsupported>{t.unsupported}</p>;
  const changed=journal.conflict;
  const current=Math.min(index,guide.stops.length-1);
  const stop=guide.stops[current]!;
  const copy=readingCopy(guide,preview);
  const gap=copy.lines.indexOf('');
  const invalid=!!draft && !isGuide(draft.value);

  const edit=steps.edit;
  const changeStop=(patch:Partial<GuideStop>)=>{
    edit({...guide,stops:guide.stops.map((s,i)=>i===current?{...s,...patch}:s)});
  };
  const select=(i:number,focus=false)=>{
    setIndex(i);
    setConfirm(null);
    if(focus) titleInput.current?.focus();
  };
  const reset=()=>{
    setFailed(false);
    setConfirm(null);
    setDirty(false);
  };
  const commit=()=>{
    if(!draft || changed || invalid) return;
    if(!journal.submit(ack=>save(draft.value,ack))){setFailed(true);return;}
    steps.close();
    reset();
  };
  const confirmAction=()=>{
    if(confirm==='remove' && guide.stops.length>1){
      const stops=guide.stops.filter((_,i)=>i!==current);
      edit({...guide,stops});
      select(Math.min(current,stops.length-1),true);
    }else if(confirm==='discard'){
      if(!journal.discard())return;
      steps.reset();
      reset();
      select(0,true);
    }
  };
  const translator=<div className="guide-editorial">
    <label>{t.decision}
      <select data-guide-strategy value={stop.strategy} onChange={e=>changeStop({strategy:e.target.value as GuideStop['strategy']})}>
        {strategies.map(choice=><option key={choice} value={choice}>{t[choice]}</option>)}
      </select>
    </label>
    <p>{t.tips[stop.strategy]}</p>
    <label>{t.note}
      <textarea data-guide-note rows={2} value={stop.note} maxLength={guideLimits.note} onChange={e=>changeStop({note:e.target.value})}/>
    </label>
  </div>;

  const saveControls=<div className="guide-row guide-submit">
    <button type="button" className="btn solid" data-guide-save disabled={!draft||changed||invalid} onClick={commit}>{t.save}</button>
    {draft && <button type="button" className="btn secondary" data-guide-discard onClick={()=>setConfirm('discard')}>{t.discard}</button>}
    {draft && <span role="status">{changed?t.conflict:invalid?t.invalid:failed?t.failed:t.dirty}</span>}
  </div>;
  return <>
    {journal.notice(lang,value=>{
      setDirty(true);
      const first=value.stops.findIndex((s,i)=>JSON.stringify(s)!==JSON.stringify(stored?.stops[i]));
      const at=Math.max(0,first);
      select(at);
      const other=lang==='ru'?'kk':'ru';
      const target=value.stops[at]![lang]===stored?.stops[at]?.[lang] && value.stops[at]![other]!==stored?.stops[at]?.[other]?other:lang;
      setWriting(target);
      setJump(target);
    })}
    <section {...steps.bindings} inert={journal.pending} className="guide-studio" data-guide-mode={mode} data-guide-brief={hasBrief||undefined} aria-label={t.heading}>
    <header className="guide-head"><h1>{t.heading}</h1>{hasBrief?saveControls:<p>{t[mode]}</p>}</header>
    <div className="guide-track">
      <div className="guide-stops" ref={strip} role="group" aria-label={t.stop}>
        {guide.stops.map((s,i)=><button type="button" key={i} data-guide-stop={i} aria-pressed={current===i}
          aria-label={t.stop+' '+(i+1)+' · '+(s.title.trim()||t.untitled)}
          onClick={()=>select(i)}><b>{String(i+1).padStart(2,'0')}</b><span>{s.title.trim()||t.untitled}</span></button>)}
      </div>
      {steps.buttons}
      <button className="btn secondary" type="button" data-guide-add disabled={guide.stops.length>=guideLimits.stops}
        onClick={()=>{edit({...guide,stops:[...guide.stops,emptyStop()]});select(guide.stops.length,true);}}>{t.add}</button>
    </div>
    {guide.stops.length===guideLimits.stops && <p className="guide-limit">{t.limit}</p>}
    <div className="guide-paper">
      <label>{t.title}<input ref={titleInput} data-guide-title maxLength={guideLimits.title} value={stop.title}
        onChange={e=>changeStop({title:e.target.value})}/></label>
      <FirstAction lang={lang} question={t.first}>
        <GuideLesson lang={lang} guide={guide} stop={stop} pace={pace} writing={writing}
          write={language=>{
            setWriting(language);
            if(scripts.current[language]) scripts.current[language]?.focus();
            else setJump(language);
          }}
          rehearse={()=>{
            if(writing===preview)activeLine.current?.focus();
            else {focusReading.current=true;setPreview(writing);}
          }}/>
      </FirstAction>
      {guided && <div className="guide-row">{order.map(l=>
        <button key={l} type="button" lang={l} className="btn secondary" data-guide-language={l} aria-pressed={writing===l}
          onClick={()=>setWriting(l)}>{languages[l]}</button>)}</div>}
      <div className="guide-columns">
        {(guided?[writing]:order).map(l=>{
          const audience=<><label>{t.audience} · {languages[l]}
            <select data-guide-audience={l} value={guide.audience[l]}
              onChange={e=>edit({...guide,audience:{...guide.audience,[l]:e.target.value}})}>
              {audiences.map(a=><option key={a} value={a}>{t[a]}</option>)}
            </select>
          </label>
          <p>{t.hints[guide.audience[l]]}</p></>;
          return <div key={l} className="guide-version">
          <label>{t.text} · {languages[l]}
            <textarea data-guide-text={l} data-guide-writing={writing===l||undefined} onFocus={()=>setWriting(l)}
              ref={el=>{scripts.current[l]=el;}} lang={l} rows={guided?3:5} value={stop[l]} maxLength={guideLimits.script}
              onChange={e=>changeStop({[l]:e.target.value})}/>
          </label>
          {!guided && <small>{stop[l].length} / {guideLimits.script}</small>}
          <details><summary>{t.audience} · {languages[l]}</summary>{audience}</details>
        </div>})}
      </div>
      <div className="guide-row">
        {guide.stops.length>1&&<b role="status">{t.stop} {current+1} / {guide.stops.length}</b>}
        {guide.stops.length>1&&<>
        <button type="button" className="btn secondary" data-guide-move="up" disabled={!current}
          onClick={()=>{edit(moveStop(guide,current,-1));select(current-1);}}>{t.up}</button>
        <button type="button" className="btn secondary" data-guide-move="down" disabled={current===guide.stops.length-1}
          onClick={()=>{edit(moveStop(guide,current,1));select(current+1);}}>{t.down}</button>
        </>}
        <button type="button" className="btn secondary" data-guide-copy disabled={guide.stops.length>=guideLimits.stops}
          onClick={()=>{
            const stops=guide.stops.slice();
            stops.splice(current+1,0,{...stop});
            edit({...guide,stops});
            select(current+1,true);
          }}>{lang==='ru'?'Копия остановки':'Аялдаманың көшірмесі'}</button>
        {guide.stops.length>1&&<button type="button" className="btn plain" data-guide-remove onClick={()=>setConfirm('remove')}>{t.remove}</button>}
      </div>
      {confirm==='remove' && <Confirmation lang={lang} action={confirm} cancel={()=>setConfirm(null)} accept={confirmAction}/>}
      {guided?<details><summary>{t.decision}</summary>{translator}</details>:translator}
      {!hasBrief&&saveControls}
      {confirm==='discard' && <Confirmation lang={lang} action={confirm} cancel={()=>setConfirm(null)} accept={confirmAction}/>}
    </div>
    <section className="guide-rehearsal">
      <div className="guide-row"><h2>{t.preview}</h2>
        {order.map(l=><button key={l} lang={l} type="button" className="btn secondary" data-guide-preview={l}
          aria-pressed={l===preview} onClick={()=>setPreview(l)}>{languages[l]}</button>)}
      </div>
      <p>{t.info}</p>
      <div className="guide-row"><strong>{t[guide.audience[preview]]}</strong>
        <span>{t.gaps}: {copy.missing}</span>
        {gap!==-1 && <button className="btn secondary" type="button" data-guide-gap
          onClick={()=>{select(gap);setWriting(preview);setJump(preview);}}>{t.fill} · {gap+1}</button>}
      </div>
      {(mode==='studio'||hasBrief) && <div className="guide-clock">
        {(!guided||!hasBrief)&&<label>{t.pace}: {pace}
          <input data-guide-pace type="range" min={60} max={180} step={5} value={pace} onChange={e=>setPace(e.target.valueAsNumber)}/>
        </label>}
        <p>{t.timing}</p>
        <div className="guide-row">{order.map(l=><b key={l} data-guide-duration={l}>
          {languages[l]} · {readingSeconds(guide,l,pace)} {t.seconds}
        </b>)}</div>
      </div>}
      <ol data-guide-script lang={preview}>
        {copy.lines.map((line,i)=><li key={i} tabIndex={i===current?-1:undefined} ref={i===current?activeLine:null}
          aria-current={i===current?'step':undefined}>{line || <em lang={lang}>{t.missing}</em>}</li>)}
      </ol>
      <button className="btn secondary" type="button" data-guide-return onClick={()=>{setWriting(preview);setJump(preview);}}>
        {t.write} · {languages[preview]}
      </button>
      <p>{t.outside}</p>
    </section>
  </section></>;
}

function Confirmation({lang,action,cancel,accept}:{
  lang:GuideLanguage; action:'remove'|'discard'; cancel:()=>void; accept:()=>void;
}) {
  const t=labels[lang];
  return <div className="guide-row" role="group">
    <p role="alert">{action==='remove'?t.confirmRemove:t.confirmDiscard}</p>
    <button type="button" className="btn secondary" onClick={cancel}>{t.cancel}</button>
    <button type="button" className="btn plain" data-guide-confirm onClick={accept}>{t[action]}</button>
  </div>;
}
