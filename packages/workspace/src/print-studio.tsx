import {useLayoutEffect,useRef,useState} from 'react';
import {changeTile,closeColors,costs,emptyPrint,grid,isPrint,layouts,limits,noteLimit,paper,parseCost,quote,shapes,titleLimit,toDraft,toPlan} from './print-model';
import type {CostKey,Cover,PrintDraft} from './print-model';
import {drawCover,height,inset,width} from './print-canvas';
import './print-studio.css';

type Props={
  lang:'ru'|'kk';
  mode:'guided'|'compare'|'studio';
  artifact:unknown;
  save:(value:unknown)=>boolean;
  setDirty:(value:boolean)=>void;
};

const labels={
  ru:{
    heading:'Мастерская тиража',design:'Обложка',cost:'План печати',
    guided:'Для кого твой журнал? Меняй узор на обложке. Сколько журналов нужно, чтобы каждому достался один?',
    compare:'Придумай обложку и сравни два тиража. Удвоится ли сумма, если напечатать вдвое больше?',
    studio:'Как дизайнер собери обложку. Как экономист выбери тираж для своего бюджета и объясни решение.',
    title:'Название на обложке',layout:'Где название?',top:'Сверху',bottom:'Снизу',
    tile:'Нажми на клетку, чтобы сменить фигуру и цвет. После двух наборов фигур останется чистая бумага.',
    brush:'Кисть',cycle:'Менять по кругу',stamp:'Выбери фигуру и ставь её в любые клетки. «Бумага» стирает фигуру.',
    cell:'Клетка',circle:'Круг',leaf:'Лист',triangle:'Треугольник',square:'Квадрат',blank:'Бумага',
    ink:'Краска 1',accent:'Краска 2',swap:'Поменять краски местами',preview:'Обложка журнала',
    unavailable:'Не удалось показать обложку. Узор можно менять по клеткам.',same:'Краски похожи. Для контраста измени одну из них.',
    faint:'Одна из красок сливается с бумагой. Чтобы фигуры было видно, выбери более тёмный цвет.',
    png:'Скачать обложку PNG',pngFail:'Не удалось подготовить PNG. Обложка осталась в редакторе.',
    count:'Экземпляров',other:'Другой тираж',fixed:'Подготовка один раз, ₸',unit:'Печать одного, ₸',budget:'Бюджет, ₸',
    model:'Учебные цены в целых тенге. Один запуск и одинаковая цена печати каждого экземпляра. Цвет на цену не влияет.',
    rates:'Изменить цены',total:'Всего',again:'Если взять ещё один экземпляр, доплата только за печать:',
    alt:'Вместо первого тиража',difference:'Разница в затратах',balance:'Останется',short:'Не хватает',
    divided:'На один экземпляр первого тиража',rest:'Остаток от деления',
    note:'Кому и сколько нужно? Почему?',outside:'Найди журнал дома. Какие фигуры на его обложке повторяются? Попробуй передать этот ритм.',
    integer:'Нужно целое число',invalid:'Проверь символы в названии и пояснении.',
    apply:'Применить к проекту',discard:'Отменить правки',cancel:'Назад',confirm:'Сбросить все правки после последнего применения?',
    dirty:'Правки ещё не в проекте.',failed:'Не удалось применить. Правки остались в редакторе.',
    unknown:'Эта версия обложки не поддерживается. Данные не изменены.',
    changed:'Проект изменился в другом месте. Чтобы не потерять данные, применение отключено.'
  },
  kk:{
    heading:'Таралым шеберханасы',design:'Мұқаба',cost:'Басып шығару жоспары',
    guided:'Журналың кімге арналған? Мұқабаның өрнегін өзгерт. Әркімге бір данадан жету үшін неше журнал керек?',
    compare:'Мұқаба жасап, екі таралымды салыстыр. Екі есе көп дана бассаң, жалпы шығын екі есе арта ма?',
    studio:'Дизайнер ретінде мұқаба жаса. Экономист ретінде бюджетіңе сай таралымды таңдап, шешіміңді түсіндір.',
    title:'Мұқабадағы атау',layout:'Атауы қайда тұрсын?',top:'Жоғарыда',bottom:'Төменде',
    tile:'Пішіні мен түсін өзгерту үшін торкөзді бас. Екі түстегі пішіндерден кейін бос торкөз шығады.',
    brush:'Қылқалам',cycle:'Кезекпен өзгерту',stamp:'Пішінді таңдап, қалаған торкөзге қой. «Қағаз» пішінді өшіреді.',
    cell:'Торкөз',circle:'Дөңгелек',leaf:'Жапырақ',triangle:'Үшбұрыш',square:'Шаршы',blank:'Қағаз',
    ink:'1-бояу',accent:'2-бояу',swap:'Бояулардың орнын ауыстыру',preview:'Журнал мұқабасы',
    unavailable:'Мұқабаны көрсету мүмкін болмады. Өрнекті торкөздер арқылы өзгертуге болады.',same:'Бояулар ұқсас. Айырмашылықты көру үшін біреуін өзгерт.',
    faint:'Бояудың бірі қағаздың түсіне ұқсайды. Пішіндер анық көрінуі үшін қоюлау түс таңда.',
    png:'Мұқабаны PNG түрінде жүктеп алу',pngFail:'PNG дайындау мүмкін болмады. Мұқаба редакторда қалды.',
    count:'Дана саны',other:'Басқа таралым',fixed:'Бір реттік дайындық, ₸',unit:'Бір дананы басу, ₸',budget:'Бюджет, ₸',
    model:'Бағалар шартты, бүтін теңгемен берілген. Дайындыққа бір рет төлейсің. Әр дананы басу бағасы бірдей, түске тәуелді емес.',
    rates:'Бағаны өзгерту',total:'Барлығы',again:'Тағы бір данаға тек басып шығару құны қосылады:',
    alt:'Бірінші таралымның орнына',difference:'Шығын айырмасы',balance:'Қалатыны',short:'Жетпейтіні',
    divided:'Бірінші таралымның бір данасына',rest:'Бөлгендегі қалдық',
    note:'Кімге қанша дана керек? Неліктен?',outside:'Үйден журнал тауып ал. Мұқабасында қандай пішіндер қайталанады? Сол ырғақты қайталап көр.',
    integer:'Бүтін сан енгіз',invalid:'Атау мен түсіндірмедегі таңбаларды тексер.',
    apply:'Жобаға енгізу',discard:'Өзгерістерді болдырмау',cancel:'Артқа',confirm:'Соңғы енгізуден кейінгі өзгерістердің бәрін қайтарасың ба?',
    dirty:'Өзгерістер әлі жобаға енгізілмеді.',failed:'Енгізу мүмкін болмады. Өзгерістер редакторда қалды.',
    unknown:'Мұқабаның бұл нұсқасына қолдау жоқ. Деректер өзгермеді.',
    changed:'Жоба басқа жерде өзгертілді. Деректер жоғалмас үшін өзгерістерді енгізу тоқтатылды.'
  }
};

function Artwork({cover,lang,edit,guided}:{cover:Cover;lang:Props['lang'];edit:(v:Partial<Cover>)=>void;guided:boolean}) {
  const t=labels[lang], canvas=useRef<HTMLCanvasElement>(null);
  const [selection,setSelection]=useState<number|null>(null);
  const brush=guided?null:selection;
  const tileName=(value:number)=>{
    const shape=shapes[(value-1)%shapes.length];
    return shape?t[shape]+', '+(value>shapes.length?t.accent:t.ink):t.blank;
  };
  const [ready,setReady]=useState(false);
  const [failed,setFailed]=useState(false);
  const {title,tiles,layout,ink,accent}=cover;
  useLayoutEffect(()=>{
    const el=canvas.current!;
    function render() {
      try {
        const ctx=el.getContext('2d');
        if(ctx && !ctx.isContextLost?.()){drawCover(ctx,cover);setReady(true);}
        else setReady(false);
      } catch {setReady(false);}
    }
    const lost=()=>setReady(false);
    render();
    el.addEventListener('contextlost',lost);
    el.addEventListener('contextrestored',render);
    return ()=>{
      el.removeEventListener('contextlost',lost);
      el.removeEventListener('contextrestored',render);
    };
  },[title,tiles,layout,ink,accent]);
  function download() {
    try {
      const a=document.createElement('a');
      a.href=canvas.current!.toDataURL('image/png');
      if(!a.href.startsWith('data:image/png;')) throw new Error();
      a.download='bagyt-cover.png';
      a.click();
      setFailed(false);
    } catch {setFailed(true);}
  }
  return <div className="print-art">
    {!guided&&<label>{t.brush}
      <select data-print-brush value={brush??''} onChange={e=>setSelection(e.target.value===''?null:Number(e.target.value))}>
        <option value="">{t.cycle}</option>
        {Array.from({length:2*shapes.length+1},(_,i)=><option key={i} value={i}>{tileName(i)}</option>)}
      </select>
    </label>}
    <p>{brush===null?t.tile:t.stamp}</p>
    <div className="print-sheet">
      <canvas width={width} height={height} ref={canvas} aria-label={t.preview+': '+title} role="img" data-print-canvas/>
      <div className="print-grid" style={inset(layout)} role="group" aria-label={brush===null?t.tile:t.stamp}>
        {tiles.map((value,i)=>{
          const name=tileName(value);
          return <button type="button" key={i} data-print-cell={i} title={name}
            aria-label={t.cell+' '+(1+Math.floor(i/grid))+', '+(i%grid+1)+': '+name}
            onClick={()=>{if(brush!==value)edit({tiles:changeTile(tiles,i,brush)});}}>{ready?null:name}</button>;
        })}
      </div>
    </div>
    {ready?<button type="button" className="btn secondary" onClick={download} data-print-png>{t.png}</button>:<p role="alert">{t.unavailable}</p>}
    {failed&&<p role="alert">{t.pngFail}</p>}
  </div>;
}

export function PrintStudio({lang,mode,artifact,save,setDirty}:Props) {
  const t=labels[lang], guided=mode==='guided', studio=mode==='studio';
  const [draft,setDraft]=useState<{base:unknown;value:PrintDraft}|null>(null);
  const [confirm,setConfirm]=useState(false);
  const [ratesOpen,setRatesOpen]=useState(false);
  const [failed,setFailed]=useState(false);
  const stored=artifact===undefined?emptyPrint():isPrint(artifact)?artifact:null;
  const work=draft?.value??(stored?toDraft(stored):null);
  if(!work) return <p data-print-unknown role="alert">{t.unknown}</p>;
  const changed=!!draft&&(!stored||(draft.base!==artifact&&JSON.stringify(draft.base)!==JSON.stringify(artifact)));
  const edit=(patch:Partial<PrintDraft>)=>{
    setDraft({base:draft?draft.base:artifact,value:{...work,...patch}});
    setConfirm(false);
    setFailed(false);
    setDirty(true);
  };
  const reset=()=>{setDraft(null);setConfirm(false);setFailed(false);setDirty(false);};
  const plan=toPlan(work);
  const commit=()=>{
    if(!draft||changed||!plan)return;
    if(save(plan))reset();
    else setFailed(true);
  };
  const fmt=new Intl.NumberFormat(lang==='kk'?'kk-KZ':'ru-KZ');
  const money=(n:number)=>fmt.format(n)+' ₸';
  const invalid=(k:CostKey)=>parseCost(k,work[k])===null;
  const field=(k:CostKey)=><label>{t[k]}
    <input type="text" inputMode="numeric" autoComplete="off" value={work[k]}
      {...{['data-print-'+k]:''}} aria-invalid={invalid(k)}
      onChange={e=>{
        if(k==='fixed'||k==='unit')setRatesOpen(true);
        edit({[k]:e.target.value.slice(0,String(limits[k]).length+1)});
      }}/>
    {invalid(k)&&<span role="alert">{t.integer}: {k==='count'||k==='other'?1:0}–{fmt.format(limits[k])}</span>}
  </label>;
  const rates=<div className="print-pair">{field('fixed')}{field('unit')}</div>;
  const a=plan&&quote(plan),b=plan&&quote(plan,'other');
  const formula=(q:ReturnType<typeof quote>)=>plan&&<p>{money(plan.fixed)} + {fmt.format(q.copies)} × {money(plan.unit)} = {money(q.total)}</p>;
  const showRates=ratesOpen||invalid('fixed')||invalid('unit');
  return <section className="print-work" data-print-mode={mode}>
    <header><h1>{t.heading}</h1><p>{t[mode]}</p></header>
    <div className="print-workbench">
      <Artwork cover={work} lang={lang} edit={edit} guided={guided}/>
      <div className="print-settings">
        <h2>{t.design}</h2>
        <label>{t.title}<input data-print-title maxLength={titleLimit} value={work.title} onChange={e=>edit({title:e.target.value})}/></label>
        <label>{t.layout}<select data-print-layout value={work.layout}
          onChange={e=>edit({layout:e.target.value==='top'?'top':'bottom'})}>
          {layouts.map(k=><option key={k} value={k}>{t[k]}</option>)}
        </select></label>
        <div className="print-pair">{(['ink','accent'] as const).map(k=><label key={k}>{t[k]}
          <input type="color" data-print-ink={k} value={work[k]} onChange={e=>edit({[k]:e.target.value})}/>
        </label>)}</div>
        {(closeColors(work.accent,paper)||closeColors(work.ink,paper))?<p role="status">{t.faint}</p>:
          closeColors(work.accent,work.ink)&&<p role="status">{t.same}</p>}
        <button type="button" className="btn secondary" onClick={()=>edit({ink:work.accent,accent:work.ink})}>{t.swap}</button>
      </div>
    </div>
    <div className="print-cost">
      <h2>{t.cost}</h2>
      <p>{t.model}</p>
      {guided&&<button type="button" className="btn secondary" data-print-rates aria-expanded={showRates}
        disabled={invalid('fixed')||invalid('unit')} onClick={()=>setRatesOpen(!showRates)}>{t.rates}</button>}
      {(!guided||showRates)&&rates}
      <div className="print-pair">{field('count')}{(!guided||invalid('other'))&&field('other')}</div>
      {(studio||invalid('budget'))&&field('budget')}
      <div className="print-bill" role="status">
        {a&&b&&plan?<><div><strong>{t.total}</strong><output data-print-total>{money(a.total)}</output></div>
          {formula(a)}
          {studio&&<p>{a.balance<0?t.short:t.balance}: <b data-print-balance>{money(Math.abs(a.balance))}</b></p>}
          {guided?<p>{t.again} {money(plan.unit)}</p>:<>
            <strong>{t.alt}</strong>{formula(b)}
            {studio&&<p>{b.balance<0?t.short:t.balance}: <b data-print-other-balance>{money(Math.abs(b.balance))}</b></p>}
            <p>{t.difference}: {money(Math.abs(a.total-b.total))}</p>
          </>}
          {studio&&<p>{t.divided}: {money(a.perCopyFloor)}. {t.rest}: {money(a.remainder)}.</p>}
        </>:costs.some(invalid)?null:<p role="alert">{t.invalid}</p>}
      </div>
      {(!guided||!!work.note)&&<label>{t.note}<input data-print-note maxLength={noteLimit} value={work.note} onChange={e=>edit({note:e.target.value})}/></label>}
    </div>
    <footer>
      {changed?<p role="alert">{t.changed}</p>:failed?<p role="alert">{t.failed}</p>:draft?<p role="status">{t.dirty}</p>:null}
      {confirm?<><strong>{t.confirm}</strong>
        <button className="btn secondary" type="button" onClick={()=>setConfirm(false)}>{t.cancel}</button>
        <button className="btn plain" type="button" onClick={reset}>{t.discard}</button>
      </>:<>
        <button data-print-save type="button" className="btn solid" disabled={!draft||!plan||changed} onClick={commit}>{t.apply}</button>
        {draft&&<button className="btn secondary" type="button" onClick={()=>setConfirm(true)}>{t.discard}</button>}
      </>}
      <p>{t.outside}</p>
    </footer>
  </section>;
}
