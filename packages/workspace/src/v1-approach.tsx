import {useState} from 'react';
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

// The mobile client already has its own photo chooser above this control.
export function HomeApproach({lang,mode,onMode,onSelectNode,onStart,disabled,withExhibit=false}:HomeProps & {withExhibit?:boolean}) {
  const t=(ru:string,kk:string)=>lang==='ru'?ru:kk;
  const [chosen,choose]=useState({guided:0,compare:0,studio:0});
  const [photoFailed,setPhotoFailed]=useState(false);
  const options=withExhibit && mode==='compare' ? [earthStart,...routes.compare] : routes[mode];
  const route=options[chosen[mode]]??options[0];
  const target=v1Node(route.id,lang);
  const other='other' in route && v1Node(route.other,lang);
  const earth=withExhibit && route.id===earthStart.id;
  return <>
  <section className="v1-approach" data-approach={mode} data-exhibit={withExhibit || undefined} data-i18n-status={lang==='kk'?'kk_review_pending':undefined}>
    <div>
      {onMode && <label><span>{t('Как работать','Жұмыс тәсілі')}</span>
        <select data-home-mode value={mode} onChange={e=>{
          const value=e.currentTarget.value;
          if(value==='guided'||value==='compare'||value==='studio')onMode(value);
        }}>
          <option value="guided">{t('Читаем вместе','Бірге оқимыз')}</option>
          <option value="compare">{t('Пробую сам','Өзім байқап көремін')}</option>
          <option value="studio">{t('Веду проект','Жоба жүргіземін')}</option>
        </select>
      </label>}
      <div className="v1-intents" role="group" aria-label={t('Выбери направление','Бағыт таңда')}>
        {options.map((item,i)=><button key={item.id} type="button" aria-pressed={route===item}
          {...{['data-'+mode+'-choice']:item.id}}
          onClick={()=>choose({...chosen,[mode]:i})}>{item.title[lang]}</button>)}
      </div>
    </div>
    {earth && target ? <button className="v1-field-body v1-earth-entry" type="button" {...{['data-'+mode+'-open']:target.id}}
      onClick={()=>onSelectNode(target.id)}>
      {photoFailed ? <span className="v1-field-copy">{apollo17.alt[lang]}</span> :
        <img src={apollo17.src} width={apollo17.width} height={apollo17.height} alt={apollo17.alt[lang]}
          fetchPriority="high" onError={()=>setPhotoFailed(true)}/>}
      <span className="v1-field-copy">
        <span className="v1-field-kicker">{apollo17.credit}</span>
        <strong aria-live="polite">{mode==='compare' ?
          t('Почему на снимке не видно всей Земли?', 'Неге бір суреттен бүкіл Жерді көре алмаймыз?') :
          t('Что на другой стороне Земли?', 'Жердің арғы бетінде не бар?')}</strong>
        <span className="v1-earth-go">{t('Открыть глобус','Глобусты ашу')} <span aria-hidden="true">→</span></span>
      </span>
    </button> : <div>
      <p aria-live="polite">{route.prompt[lang]}</p>
      {target && <button className="v1-btn" type="button" {...{['data-'+mode+'-open']:target.id}}
        onClick={()=>onSelectNode(target.id)}>{target.title} →</button>}
      {other && <button className="v1-btn" type="button" data-compare-other={other.id}
        onClick={()=>onSelectNode(other.id)}>{other.title} →</button>}
      {'tool' in route && <button className="v1-btn v1-primary" type="button" data-studio-new={route.tool}
        disabled={disabled} onClick={()=>onStart(route.tool)}>{t('Создать с нуля','Жаңадан жасау')}</button>}
    </div>}
  </section>
  {withExhibit && route.id==='phenomenon:evidence-charyn' && <HomeField lang={lang} mode={mode} onSelectNode={onSelectNode}/>}
  </>;
}
