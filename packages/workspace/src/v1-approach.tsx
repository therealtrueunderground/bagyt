import {useId,useState} from 'react';
import {v1Node,type V1NodeId,type V1Tool} from '@bagyt/journeys';
import type {HomeProps} from './v1-shell';
import {apollo17} from '../../../ui/media/apollo17';
import {HomeField} from './v1-home-field';

// Editorial alternatives, never a score or an inferred school grade.
// kk_review_pending
const pair=(ru:string,kk:string)=>({ru,kk});
type Choice={title:ReturnType<typeof pair>,prompt:ReturnType<typeof pair>,id:V1NodeId};
const earthStart={title:pair('Земля','Жер'),prompt:pair('Поверни Землю. Что прячется за краем?','Жерді бұр. Арғы бетінде не бар?'),id:'phenomenon:space-earth'} as const;
const routes={
  guided:[
    earthStart,
    {title:pair('Тень','Көлеңке'),prompt:pair('Подвинь фигурку. Как сделать тень больше?','Пішінді жылжыт. Көлеңкені қалай үлкейтесің?'),id:'phenomenon:light'},
    {title:pair('Чарын','Шарын'),prompt:pair('Что можно узнать по фотографии скал?','Жартастардың суретінен нені білуге болады?'),id:'phenomenon:evidence-charyn'}
  ],
  compare:[
    {title:pair('Озеро','Көл'),prompt:pair('Озеро уменьшилось или берег закрыли облака? Сравни снимки и проверь, что видно на глобусе.',
      'Көл кішірейді ме, әлде жағасын бұлт жапты ма? Суреттерді салыстыр да, глобустан не көрінетінін тексер.'),id:'profession:space-sensing',other:'phenomenon:space-earth'},
    {title:pair('Источники','Дереккөздер'),prompt:pair('Что видно на фото Чарына, а что добавляет подпись? Посмотри на тот же вопрос глазами историка.',
      'Шарын суретінен не көрінеді? Сурет астындағы жазу не қосады? Осы сұраққа тарихшының көзімен қара.'),id:'phenomenon:evidence-charyn',other:'profession:evidence'}
  ],
  studio:[
    {title:pair('Аудиогид','Аудиогид'),prompt:pair('Опиши Чарын за 20 секунд. Какие слова помогают представить место, не выдавая догадку за факт?',
      'Шарынды 20 секундта сипатта. Жорамалды дерек деп айтпай, тыңдаушыға сол жерді қалай елестетесің?'),id:'phenomenon:evidence-charyn',tool:'guide'},
    {title:pair('Сцена','Сахна'),prompt:pair('Выбери размер тени. Добейся его двумя способами и реши, какой оставляет больше места для движения.',
      'Көлеңкенің өлшемін таңда. Оған екі тәсілмен қол жеткіз де, қайсысы қозғалысқа көбірек орын қалдыратынын анықта.'),id:'profession:light-stage',tool:'light'},
    {title:pair('План','Жоспар'),prompt:pair('Где пройдёт посетитель? Сравни два расположения мебели и проверь самый узкий проход.',
      'Келуші қай жерден өтеді? Жиһазды екі түрлі орналастырып, ең тар өткелді тексер.'),id:'profession:plan',tool:'plan'}
  ]
} as const satisfies {
  guided: readonly Choice[];
  compare: readonly (Choice & {other:V1NodeId})[];
  studio: readonly (Choice & {tool:V1Tool})[];
};

// This is a set of entrances, not a checklist or a record of the child's activity.
// The real Atlas handles predictions, evidence, and the transfer into a Guide.
type StartingPoint = 'earth' | 'charyn' | 'make' | 'return';
type Orientation = Pick<HomeProps,'lang'|'mode'|'navigate'|'onSelectNode'> & {
  initial?: 'earth'|'charyn'; hasWork?:boolean; expanded?:boolean;
};
export function FirstSteps({lang,mode,navigate,onSelectNode,initial='earth',hasWork=false,expanded=false}:Orientation) {
  const id=useId();
  const t=(ru:string,kk:string)=>lang==='ru'?ru:kk;
  const [chosen,choose]=useState<StartingPoint>(initial);
  const [visible,show]=useState(expanded);
  const guided=mode==='guided';
  const actions={
    earth:{
      label:t('Исследовать','Зерттеу'),
      title:t('Успеет ли группа на прогулку до темноты?','Топ қараңғы түскенше серуендеп үлгере ме?'),
      hint:guided
        ? t('На глобусе выбери Астану. Переключи июнь и декабрь. Когда вечером ещё светло?',
            'Глобустан Астананы таңда. Маусым мен желтоқсанды кезекпен қара. Қай айда кешке әлі жарық?')
        : t('Сравни июнь и декабрь в Астане и Кейптауне. В аудиогиде объясни, почему перед прогулкой нужно сверить закат с местным календарём.',
            'Астана мен Кейптаунда маусым мен желтоқсанды салыстыр. Серуенге шығар алдында күннің бату уақытын жергілікті күнтізбеден неге тексеру керегін аудиогидте түсіндір.'),
      action:t('Сравнить длину дня','Күн ұзақтығын салыстыру'),
      open:()=>onSelectNode('concept:space-seasons')
    },
    charyn:{
      label:t('Проверить','Тексеру'),
      title:t('Что можно доказать снимком Чарына?','Шарынның суреті нені дәлелдейді?'),
      hint:guided
        ? t('Покажи на снимке скалы. А можно ли по фото узнать, в каком году ЮНЕСКО включила Чарын в список биосферных резерватов?',
            'Суреттен жартастарды көрсет. ЮНЕСКО Шарынды биосфералық резерваттар тізіміне қай жылы қосқанын суреттен біле аласың ба?')
        : t('Как редактор, сравни фото и запись ЮНЕСКО. Выбери утверждение, которое подтверждает источник, и опиши каньон своими словами.',
            'Редактор сияқты сурет пен ЮНЕСКО жазбасын салыстыр. Дереккөз растайтын тұжырымды таңда да, шатқалды өз сөзіңмен сипатта.'),
      action:t('Сопоставить источники','Дереккөздерді салыстыру'),
      open:()=>onSelectNode('phenomenon:evidence-charyn')
    },
    make:{
      label:t('Создать','Жасау'),
      title:t('Как показать то, что ты придумал?','Ойыңды қалай көрсетесің?'),
      hint:guided
        ? t('В Мастерской выбери «Театр света». Подвинь фигурку и посмотри, что станет с тенью.',
            'Шеберханадан «Жарық театрын» таңда. Пішінді жылжытып, көлеңкенің қалай өзгеретінін байқа.')
        : t('Начни с чистого листа в Мастерской. Сделай сцену, напиши текст для слушателя или расставь мебель так, чтобы осталось место для прохода.',
            'Шеберханада өз жобаңа кіріс. Сахна жаса, тыңдаушыға мәтін жаз немесе жиһазды өтуге орын қалатындай етіп орналастыр.'),
      action:t('Выбрать инструмент','Құралды таңдау'),
      open:()=>navigate('workshop')
    },
    return:{
      label:t('Продолжить','Жалғастыру'),
      title:t('Как попробовать иначе и оставить первую идею?','Алғашқы ойыңды сақтап, басқа тәсілді қалай сынайсың?'),
      hint:t('В Проектах создай копию работы. Открой её и измени одну деталь. Оригинал останется в списке.',
             'Жобаларда жұмыстың көшірмесін жаса. Оны ашып, бір бөлшегін өзгерт. Түпнұсқа тізімде қалады.'),
      action:t('К своим проектам','Жобаларыма өту'),
      open:()=>navigate('projects')
    }
  };
  const active=chosen==='return'&&!hasWork ? initial : chosen;
  const step=actions[active];
  const title=t('Как начать свой проект?','Өз жобамды қалай бастаймын?');
  return <details className="v1-first-steps" data-first-steps="" open={visible}
    data-i18n-status={lang==='kk'?'kk_review_pending':undefined}
    onToggle={event=>{show(event.currentTarget.open);if(!event.currentTarget.open)choose(initial)}}
    onKeyDown={event=>{
      if(event.key==='Escape'&&event.currentTarget.open){
        event.preventDefault();
        // A quick Escape → Enter can coalesce native toggle events into one open.
        // Do not defer resetting the selected route to the closing toggle.
        show(false);
        choose(initial);
        event.currentTarget.open=false;
        event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
    <summary onClick={event=>{if(event.currentTarget.closest('details')?.open)choose(initial)}}>{title}</summary>
    <div className="v1-step-body">
      <div className="v1-step-choices" role="group" aria-label={title}>
        {(['earth','charyn','make','return'] as const).map(key=>key==='return'&&!hasWork ? null :
          <button type="button" key={key} data-step-choice={key} aria-controls={id}
            aria-pressed={active===key} onClick={()=>choose(key)}>{actions[key].label}</button>)}
      </div>
      <div id={id} className="v1-step-result">
        <div aria-live="polite" aria-atomic="true"><strong>{step.title}</strong><p>{step.hint}</p></div>
        <button type="button" className="v1-btn v1-primary" data-step-open={active} onClick={step.open}>
          {step.action} <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  </details>;
}

// The mobile client already has its own photo chooser above this control.
export function HomeApproach({lang,mode,onMode,onSelectNode,onStart,navigate,disabled,resume,recent,withExhibit=false,title,mobileScene}:HomeProps & {
  withExhibit?:boolean; title?:string; mobileScene?:'space'|'canyon';
}) {
  const t=(ru:string,kk:string)=>lang==='ru'?ru:kk;
  const [chosen,choose]=useState({guided:0,compare:0,studio:0});
  const [photoFailed,setPhotoFailed]=useState(false);
  const options=withExhibit && mode==='compare' ? [earthStart,...routes.compare] : routes[mode];
  const route=options[chosen[mode]]??options[0];
  const target=v1Node(route.id,lang);
  const other='other' in route && v1Node(route.other,lang);
  const earth=withExhibit && route.id===earthStart.id;
  const canyon=withExhibit && route.id==='phenomenon:evidence-charyn';
  const depth=onMode && <label className="v1-depth">
    <span>{t('Как работать','Жұмыс тәсілі')}</span>
    <select data-home-mode value={mode} onChange={e=>{
      const value=e.currentTarget.value;
      if(value==='guided'||value==='compare'||value==='studio')onMode(value);
    }}>
      <option value="guided">{t('Читаем вместе','Бірге оқимыз')}</option>
      <option value="compare">{t('Пробую сам','Өзім байқап көремін')}</option>
      <option value="studio">{t('Веду проект','Жоба жүргіземін')}</option>
    </select>
  </label>;
  const initial=canyon||mobileScene==='canyon' ? 'charyn' : 'earth';
  const orientation=<FirstSteps key={initial} lang={lang} mode={mode} navigate={navigate} onSelectNode={onSelectNode}
    initial={initial} hasWork={!!resume||!!recent?.length}/>;
  return <section className="v1-approach" data-approach={mode} data-exhibit={withExhibit || undefined}
    data-i18n-status={lang==='kk'?'kk_review_pending':undefined}>
    {!withExhibit && orientation}
    <div className="v1-choice-line">
      {title && <h1>{title}</h1>}
      {!withExhibit && depth}
      <div className="v1-intents" role="group" aria-label={t('Выбери направление','Бағыт таңда')}>
        {options.map((item,i)=><button key={item.id} type="button" aria-pressed={route===item}
          aria-controls="v1-exhibit" {...{['data-'+mode+'-choice']:item.id}}
          onClick={()=>choose({...chosen,[mode]:i})}>{item.title[lang]}</button>)}
      </div>
    </div>
    <div id="v1-exhibit">
      {earth && target ? <button className="v1-earth-entry" type="button" {...{['data-'+mode+'-open']:target.id}}
        onClick={()=>onSelectNode(target.id)}>
        {photoFailed ? <span className="v1-field-copy">{apollo17.alt[lang]}</span> :
          <img src={apollo17.src} width={apollo17.width} height={apollo17.height} alt={apollo17.alt[lang]}
            fetchPriority="high" onError={()=>setPhotoFailed(true)}/>}
        <span className="v1-field-copy">
          <strong aria-live="polite">{mode==='compare' ?
            t('Почему на снимке не видно всей Земли?', 'Неге бір суреттен бүкіл Жерді көре алмаймыз?') :
            t('Что на другой стороне Земли?', 'Жердің арғы бетінде не бар?')}</strong>
          <span>{mode==='compare'
            ? t('Посмотри на Землю со стороны Астаны и Кейптауна. Что скроется за краем?',
                'Жерге Астана мен Кейптаун тұсынан қара. Қай жер көзден таса болады?')
            : t('На снимке видна Африка. А где Тихий океан? Проверь на глобусе.',
                'Суретте Африка көрінеді. Ал Тынық мұхиты қайда? Глобустан қарап көр.')}</span>
          <span className="v1-earth-go">{t('Открыть глобус','Глобусты ашу')} <span aria-hidden="true">→</span></span>
        </span>
      </button> : <>
        {canyon && <HomeField lang={lang} mode={mode} onSelectNode={onSelectNode}/>}
        <div className="v1-inquiry">
          <p aria-live="polite">{route.prompt[lang]}</p>
          {target && <button className="v1-btn" type="button" {...{['data-'+mode+'-open']:target.id}}
            onClick={()=>onSelectNode(target.id)}>{target.title} →</button>}
          {other && <button className="v1-btn" type="button" data-compare-other={other.id}
            onClick={()=>onSelectNode(other.id)}>{other.title} →</button>}
          {'tool' in route && <button className="v1-btn v1-primary" type="button" data-studio-new={route.tool}
            disabled={disabled} onClick={()=>onStart(route.tool)}>{t('Создать с нуля','Жаңадан жасау')}</button>}
        </div>
      </>}
    </div>
    {withExhibit && <div className="v1-exhibit-foot">
      {earth && !photoFailed && <details>
        <summary>{t('Снимок','Сурет')} · NASA, Apollo 17</summary>
        <p>{apollo17.credit} · {t('7 декабря 1972 года','1972 жылғы 7 желтоқсан')}</p>
        <a href={apollo17.source} target="_blank" rel="noopener noreferrer">
          {t('Оригинал в архиве NASA','NASA мұрағатындағы түпнұсқа')} ↗
        </a>
      </details>}
      {depth}
    </div>}
    {withExhibit && orientation}
  </section>;
}
