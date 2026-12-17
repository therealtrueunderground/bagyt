import {useId,useLayoutEffect,useRef,useState} from 'react';
import {changeTile,closeColors,costs,emptyPrint,firstCover,firstCoverPalette,grid,isPrint,layouts,limits,noteLimit,paper,parseCost,quote,shapes,titleLimit,toDraft,toPlan} from './print-model';
import type {CostKey,Cover,PrintDraft,PrintPlan} from './print-model';
import {drawCover,height,inset,width} from './print-canvas';
import './print-studio.css';

type Props={
  lang:'ru'|'kk';
  mode:'guided'|'compare'|'studio';
  artifact:unknown;
  save:(value:unknown)=>boolean;
  setDirty:(value:boolean)=>void;
  allowDownload?:boolean;
  saving?:boolean;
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
    note:'Наблюдение или решение',outside:'Найди журнал дома. Какие фигуры на его обложке повторяются? Попробуй передать этот ритм.',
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
    note:'Бақылау немесе шешім',outside:'Үйден журнал тауып ал. Мұқабасында қандай пішіндер қайталанады? Сол ырғақты қайталап көр.',
    integer:'Бүтін сан енгіз',invalid:'Атау мен түсіндірмедегі таңбаларды тексер.',
    apply:'Жобаға енгізу',discard:'Өзгерістерді болдырмау',cancel:'Артқа',confirm:'Соңғы енгізуден кейінгі өзгерістердің бәрін қайтарасың ба?',
    dirty:'Өзгерістер әлі жобаға енгізілмеді.',failed:'Енгізу мүмкін болмады. Өзгерістер редакторда қалды.',
    unknown:'Мұқабаның бұл нұсқасына қолдау жоқ. Деректер өзгермеді.',
    changed:'Жоба басқа жерде өзгертілді. Деректер жоғалмас үшін өзгерістерді енгізу тоқтатылды.'
  }
};

function Artwork({cover,lang,edit,guided,allowDownload=true,shortHint,onCanvas}:{cover:Cover;lang:Props['lang'];edit:(v:Partial<Cover>)=>void;guided:boolean;allowDownload?:boolean;shortHint?:string;onCanvas?:(source:HTMLCanvasElement|null)=>void}) {
  const t=labels[lang], canvas=useRef<HTMLCanvasElement>(null);
  const [selection,setSelection]=useState<number|null>(null);
  const [announced,setAnnounced]=useState('');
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
  useLayoutEffect(()=>{onCanvas?.(ready?canvas.current:null);},[ready,onCanvas]);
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
    {!shortHint&&<p>{brush===null?t.tile:t.stamp}</p>}
    <div className="print-sheet">
      <canvas width={width} height={height} ref={canvas} aria-label={t.preview+': '+title} role="img" data-print-canvas/>
      <div className="print-grid" style={inset(layout)} role="group" aria-label={shortHint??(brush===null?t.tile:t.stamp)}>
        {tiles.map((value,i)=>{
          const name=tileName(value);
          return <button type="button" key={i} data-print-cell={i} title={name}
            aria-label={t.cell+' '+(1+Math.floor(i/grid))+', '+(i%grid+1)+': '+name}
            onClick={()=>{
              if(brush===value)return;
              const next=changeTile(tiles,i,brush);
              edit({tiles:next});
              if(shortHint) setAnnounced(t.cell+' '+(1+Math.floor(i/grid))+', '+(i%grid+1)+': '+tileName(next[i]!));
            }}>{ready?null:name}</button>;
        })}
      </div>
    </div>
    {!ready?<p role="alert">{t.unavailable}</p>:allowDownload?<button type="button" className="btn secondary" onClick={download} data-print-png>{shortHint?(lang==='ru'?'Скачать PNG':'PNG жүктеп алу'):t.png}</button>:null}
    {shortHint&&<span className="visually-hidden" role="status" data-cover-edited>{announced}</span>}
    {failed&&<p role="alert">{t.pngFail}</p>}
  </div>;
}


// Uses the existing artwork renderer and output format, with no project or print-order dependency.
const playCopy={
  ru:{ title:'Сделай свою обложку', start:'Нажми на любую клетку и посмотри, как меняется рисунок.',
    draft:'Черновик останется только до выхода, пока не сохранишь проект.', quick:['Палитра','Цвета ↔','Отменить'],
    save:'Сохранить как проект', saving:'Сохраняю…', failed:'Не удалось сохранить проект. Черновик остался здесь.',
    note:'Что изменилось и почему? (необязательно)', lessonContrast:'Проверить себя: контраст', local:'Откроется отдельная работа в «Проектах» на этом устройстве.', invalidTitle:'Проверь символы в названии или записи.',
    undo:'Отменить последнее изменение', fresh:'Начать с пустого листа',
    withoutHeading:'Сохранить без надписи', listName:'В списке проектов:',
    swap:'Поменять цвета местами', change:'Поменять палитру',
    swapped:'Цвета поменялись местами', palette:['Тёплые цвета','Сине-зелёные цвета','Фиолетовые и золотые цвета'],
    learn:'Что меняет ритм рисунка?',
    bridge:'Повтори одну фигуру, а потом замени только её последнюю копию. Что первым бросается в глаза? Повтор создаёт ритм, а отличающаяся фигура может привлечь внимание. Это не правило, по которому нужно рисовать.',
    next:'Попробовать без экрана', nextText:'Перенеси любой фрагмент на бумагу или используй PNG как обложку своей заметки. Для новой версии поменяй всего одну деталь.',
    geometry:'Геометрия: по обе стороны середины', geometryBody:'На сетке 4 × 4 середина проходит между вторым и третьим столбцами. Два одинаковых круга в первой и четвёртой клетках одного ряда отражают друг друга. Это не делает симметричным весь рисунок.',
    mirror:'Поставить два зеркальных круга', lesson:'Как ещё работает масштаб · открыть урок',
    color:'Цвет и читаемость', colorBody:'Выбери фигуру, которая первой бросается в глаза. Поменяй краски местами. Теперь заметнее она или другая? Форма и расположение фигур не меняются, цвет названия тоже.',
    contrast:'Разобраться в контрасте · Атлас', design:'Дизайн: как выглядит маленькая обложка?',
    small:'Обложка шириной 96 пикселей', untitled:'Без названия', noSmall:'Не удалось показать уменьшенную копию.',
    designBody:'Что замечаешь первым: название или узор? Попробуй заменить длинное название одним словом и сравни. Так дизайнер проверяет, что читатель увидит в каталоге.',
    designer:'Что делает графический дизайнер · Атлас', path:'Записать свой вопрос в «Моём пути»',
    library:'Краеведческие материалы библиотеки им. Сланова ↗', libraryBody:'Если будешь в библиотеке в Атырау, сравни две доступные обложки книг о крае: на какой быстрее понять тему? Это не запись на мероприятие.' ,
    back:'К другим пробам', tileIntro:'Нажми на клетку, чтобы сменить узор.'},
  kk:{ title:'Өз мұқабаңды жаса', start:'Кез келген торкөзді басып, өрнектің қалай өзгеретінін көр.',
    draft:'Жоба ретінде сақтамасаң, нобай шыққанға дейін ғана қалады.', quick:['Түстер','Ауыстыр ↔','Болдырмау'],
    save:'Жоба ретінде сақтау', saving:'Сақталып жатыр…', failed:'Жоба сақталмады. Нобай осында қалды.',
    note:'Не өзгерді және неге? (міндетті емес)', lessonContrast:'Өзіңді тексер: контраст', local:'«Жобалар» бөлімінде осы құрылғыға сақталатын бөлек жұмыс ашылады.', invalidTitle:'Атау мен жазбадағы таңбаларды тексер.',
    undo:'Соңғы өзгерісті болдырмау', fresh:'Бос парақтан бастау',
    withoutHeading:'Жазусыз сақтау', listName:'Жобалар тізіміндегі атауы:',
    swap:'Түстердің орнын ауыстыру', change:'Түс үйлесімін өзгерту',
    swapped:'Түстердің орны ауысты', palette:['Жылы түстер','Көк және жасыл түстер','Күлгін және алтын түстер'],
    learn:'Өрнектің ырғағы қалай өзгереді?',
    bridge:'Бір пішінді бірнеше рет қайтала, содан кейін тек соңғысын өзгерт. Көзің алдымен қай пішінге түседі? Қайталану ырғақ береді, ал өзгеше пішін назарды аударуы мүмкін. Бұл міндетті сурет салу ережесі емес.',
    next:'Экрансыз байқап көр', nextText:'Бір бөлігін қағазға түсір немесе PNG суретін жазбаңа мұқаба ет. Жаңа нұсқада бір ғана бөлшекті өзгерт.',
    geometry:'Геометрия: ортаның екі жағында', geometryBody:'4 × 4 тордың ортасы екінші және үшінші бағанның арасынан өтеді. Бір қатардың бірінші және төртінші торкөзіндегі бірдей дөңгелектер айнадағыдай орналасады. Бұл бүкіл өрнек симметриялы деген сөз емес.',
    mirror:'Екі дөңгелекті айнадағыдай орналастыру', lesson:'Масштаб тағы қайда қолданылады? · Сабақ',
    color:'Түс пен оқылымдылық', colorBody:'Көзіңе бірден түскен пішінді таңда. Бояулардың орнын ауыстыр. Енді сол пішін көзге түсе ме, әлде басқасы ма? Пішіндер мен олардың орны да, атаудың түсі де өзгермейді.',
    contrast:'Түстердің айырмасын түсіну · Атлас', design:'Дизайн: кішірейтілген мұқаба қалай көрінеді?',
    small:'Ені 96 пиксель болатын мұқаба', untitled:'Атаусыз', noSmall:'Кішірейтілген көшірмені көрсету мүмкін болмады.',
    designBody:'Алдымен көзіңе не түседі: атау ма, өрнек пе? Ұзын атауды бір сөзбен алмастырып, салыстыр. Дизайнер оқырман каталогтан не көретінін осылай тексереді.',
    designer:'Графикалық дизайнер не істейді? · Атлас', path:'Сұрағымды «Менің жолыма» жазу',
    library:'Ғ. Сланов атындағы кітапхананың өлкетану материалдары ↗', libraryBody:'Атыраудағы кітапханаға барсаң, өлке туралы қолжетімді екі кітаптың мұқабасын салыстыр. Қайсысының тақырыбы бірден түсінікті? Бұл іс-шараға жазылу емес.',
    back:'Басқа сынамаларға оралу', tileIntro:'Өрнекті өзгерту үшін торкөзді бас.'},
} as const;
const singleNote=(value:string)=>value.replace(/\r?\n/gu,' ');
const playPalettes=[firstCoverPalette,['#185275','#25704d'],['#542366','#916121']] as const;

// Copy the finished artwork, never its editor grid or a second interpretation of the design.
function CoverThumbnail({source,cover,lang}:{source:HTMLCanvasElement|null;cover:Cover;lang:Props['lang']}) {
  const thumb=useRef<HTMLCanvasElement>(null), t=playCopy[lang];
  const [url,setUrl]=useState('');
  useLayoutEffect(()=>{
    if(!source){setUrl('');return;}
    try {
      // Downsample before encoding. Only the original canvas is editable/exportable.
      if(!thumb.current){
        thumb.current=document.createElement('canvas');
        thumb.current.width=192;
        thumb.current.height=240;
      }
      const target=thumb.current;
      const ctx=target.getContext('2d');
      if(!ctx||ctx.isContextLost?.()){setUrl('');return;}
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(source,0,0,target.width,target.height);
      const png=target.toDataURL('image/png');
      setUrl(png.startsWith('data:image/png;')?png:'');
    } catch {setUrl('');}
  },[source,cover]);
  return <figure className="cover-play-check">
    {url&&<img data-cover-thumbnail width={96} height={120} src={url} draggable={false}
      alt={t.small+': '+(cover.title.trim()||t.untitled)} onError={()=>setUrl('')}/>}
    <figcaption>
      {url?<strong>{t.small}</strong>:<span role="status">{t.noSmall}</span>}
      <p>{t.designBody}</p>
    </figcaption>
  </figure>;
}

export function CoverPlay({lang,allowDownload,active,onVisit,initialSwap=false,onSave,untitledName,blocked,busy,failed}:{
  lang:Props['lang'];allowDownload:boolean;active:boolean;
  onVisit:(stop:'contrast'|'design'|'path'|'lesson'|'contrast-lesson')=>void;initialSwap?:boolean;
  onSave?:((value:PrintPlan)=>void)|undefined;untitledName:string;blocked?:boolean;busy?:boolean;failed?:boolean;
}) {
  const t=playCopy[lang], nameHint=useId();
  const area=useRef<HTMLElement>(null);
  const [source,setSource]=useState<HTMLCanvasElement|null>(null);
  const [designOpen,setDesignOpen]=useState(false);
  const wasActive=useRef(active);
  useLayoutEffect(()=>{
    const resumed=active&&!wasActive.current;
    wasActive.current=active;
    if(!resumed)return;
    const frame=requestAnimationFrame(()=>area.current?.querySelector<HTMLButtonElement>('[data-print-cell="0"]')?.focus());
    return ()=>cancelAnimationFrame(frame);
  },[active]);
  const [state,setState]=useState<{now:Cover;previous?:Cover}>(()=>({now:firstCover(lang,initialSwap)}));
  const cover=state.now;
  const plan={...emptyPrint(),...cover};
  const valid=isPrint(plan), named=cover.title.trim().length>0;
  const edit=(patch:Partial<Cover>)=>{if(!busy)setState(s=>({now:{...s.now,...patch},previous:s.now}));};
  const palette=playPalettes.findIndex(([ink,accent])=>ink===cover.ink&&accent===cover.accent);
  const paletteLabel=palette<0?t.swapped:t.palette[palette];
  function nextPalette(){
    const [ink,accent]=playPalettes[(palette+1)%playPalettes.length]!;
    edit({ink,accent});
  }
  return <section ref={area} className="cover-play v1-local" data-cover-play="" aria-busy={busy||undefined} aria-labelledby="cover-play-title">
    <header>
      <div className="cover-play-top">
        <a href="#home" className="v1-btn" data-cover-exit>{t.back}</a>
        <p className="cover-play-note" data-cover-draft>{t.draft}</p>
      </div>
      <h1 id="cover-play-title">{t.title}</h1>
      <p>{t.start}</p>
    </header>
    <div className="cover-play-actions cover-play-quick">
      <button type="button" className="v1-btn" aria-label={t.change} disabled={busy} onClick={nextPalette} data-cover-palette>{t.quick[0]}</button>
      <button type="button" className="v1-btn" aria-label={t.swap} disabled={busy} onClick={()=>edit({ink:cover.accent,accent:cover.ink})} data-cover-swap>{t.quick[1]}</button>
      <button type="button" className="v1-btn" aria-label={t.undo} disabled={!state.previous||busy} onClick={()=>setState(s=>s.previous?{now:s.previous}:s)} data-cover-undo>{t.quick[2]}</button>
      <span className="visually-hidden" data-cover-palette-value={String(palette)} role="status">{paletteLabel}</span>
    </div>
    <div className="cover-play-stage">
      <Artwork cover={cover} lang={lang} edit={edit} guided allowDownload={allowDownload} shortHint={t.tileIntro} onCanvas={setSource}/>
      <div className="cover-play-controls">
        <label>{labels[lang].title}
          <input type="text" value={cover.title} maxLength={titleLimit} autoComplete="off" data-cover-title disabled={busy} onChange={e=>edit({title:e.currentTarget.value})}/>
        </label>
        <div className="cover-play-actions">
          <button type="button" className="v1-btn" onClick={()=>edit({tiles:Array(grid*grid).fill(0)})} data-cover-blank>{t.fresh}</button>
        </div>
        <section className="cover-play-observe" aria-label={t.color}>
          <h2>{t.color}</h2>
          <p>{t.colorBody}</p>
          <label>{t.note}
            <textarea rows={2} value={cover.note} maxLength={noteLimit} autoComplete="off" data-cover-observation disabled={busy} onChange={e=>edit({note:singleNote(e.currentTarget.value)})}/>
          </label>
          <button type="button" className="v1-btn" data-cover-lesson onClick={()=>onVisit('contrast-lesson')}>{t.lessonContrast}</button>
        </section>
        {onSave&&<div className="cover-play-commit">
          <button type="button" className="v1-btn v1-primary" data-cover-save disabled={!valid||!named||blocked||busy}
            onClick={()=>{if(valid&&named&&!blocked&&!busy)onSave(plan);}}>{busy?t.saving:t.save}</button>
          {valid&&!named&&<div className="cover-play-untitled">
            <p id={nameHint}>{t.listName} <strong>{untitledName}</strong></p>
            <button type="button" className="v1-btn" data-cover-save-without-heading disabled={blocked||busy}
              aria-describedby={nameHint} onClick={()=>{if(!blocked&&!busy)onSave(plan);}}>{t.withoutHeading}</button>
          </div>}
          <p className="cover-play-note">{t.local}</p>
          {!valid&&<p role="alert">{t.invalidTitle}</p>}
          {failed&&<p role="alert">{t.failed}</p>}
        </div>}
      </div>
    </div>
    <div className="cover-play-more">
      <details data-cover-knowledge><summary>{t.learn}</summary><p>{t.bridge}</p></details>
    <details data-cover-geometry><summary>{t.geometry}</summary><p>{t.geometryBody}</p>
      <button type="button" className="v1-btn" data-cover-mirror onClick={()=>{
        const tiles=[...cover.tiles];tiles[4]=1;tiles[7]=1;edit({tiles});
      }}>{t.mirror}</button>
      <button type="button" className="v1-btn" data-cover-detour="lesson" onClick={()=>onVisit('lesson')}>{t.lesson}</button>
    </details>
    <details data-cover-color><summary>{t.color}</summary><p>{t.colorBody}</p>
      <button type="button" className="v1-btn" data-cover-detour="contrast" onClick={()=>onVisit('contrast')}>{t.contrast}</button>
    </details>
    <details data-cover-design onToggle={e=>setDesignOpen(e.currentTarget.open)}>
      <summary>{t.design}</summary>
      {designOpen&&<CoverThumbnail source={source} cover={cover} lang={lang}/>}
      <button type="button" className="v1-btn" data-cover-detour="design" onClick={()=>onVisit('design')}>{t.designer}</button>
    </details>
    <details data-cover-outside><summary>{t.next}</summary><p>{t.nextText}</p>
      <p>{t.libraryBody}</p><a href={lang==='ru'?'https://atyraulib.kz/ru/kraevedcheskij-fond/':'https://atyraulib.kz/olketanuga-katysty-makalalardyn-jelektrondy-nuskasy/'}
        target="_blank" rel="noreferrer noopener" data-cover-library>{t.library}</a>
    </details>
    <button type="button" className="v1-btn" data-cover-detour="path" onClick={()=>onVisit('path')}>{t.path}</button>
    </div>
  </section>;
}

export function PrintStudio({lang,mode,artifact,save,setDirty,allowDownload=true,saving=false}:Props) {
  const t=labels[lang], guided=mode==='guided', studio=mode==='studio';
  const [draft,setDraft]=useState<{base:unknown;value:PrintDraft}|null>(null);
  const [confirm,setConfirm]=useState(false);
  const [ratesOpen,setRatesOpen]=useState(false);
  const [costOpen,setCostOpen]=useState(false);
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
      <Artwork cover={work} lang={lang} edit={edit} guided={guided} allowDownload={allowDownload}/>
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
      <h2>{t.note}</h2>
      <label className="print-observation">
        <textarea rows={2} aria-label={t.note} data-print-note maxLength={noteLimit} value={work.note} onChange={e=>edit({note:singleNote(e.currentTarget.value)})}/>
      </label>
      {guided&&<button className="btn secondary" type="button" data-print-cost aria-expanded={costOpen} onClick={()=>setCostOpen(!costOpen)}>{t.cost}</button>}
      {(!guided||costOpen)&&<>
      {!guided&&<h2>{t.cost}</h2>}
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
      </>}
    </div>
    <footer>
      {changed?<p role="alert">{t.changed}</p>:failed?<p role="alert">{t.failed}</p>:draft?<p role="status">{t.dirty}</p>:null}
      {confirm?<><strong>{t.confirm}</strong>
        <button className="btn secondary" type="button" onClick={()=>setConfirm(false)}>{t.cancel}</button>
        <button className="btn plain" type="button" onClick={reset}>{t.discard}</button>
      </>:<>
        <button data-print-save type="button" className="btn solid" disabled={!draft||!plan||changed||saving} onClick={commit}>{t.apply}</button>
        {draft&&<button className="btn secondary" type="button" onClick={()=>setConfirm(true)}>{t.discard}</button>}
      </>}
      <p>{t.outside}</p>
    </footer>
  </section>;
}
