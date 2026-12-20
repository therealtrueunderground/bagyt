import React from 'react';
import {textFor} from './learning-model.mjs';

export function MaterialNotes({origin,locale,activity}){
 const tr=(ru,kk)=>locale==='kk'?kk:ru,media=origin.media;
 return <details className="learning-material-notes" data-learning-provenance>
  <summary>{tr('Откуда взяты материалы','Материалдардың дереккөздері')}</summary>
  <dl>
   <dt>{tr('Текст и задания','Мәтін мен тапсырмалар')}</dt>
   <dd data-learning-material="authored">{tr('Учебный текст BAĞYT. Ссылки ниже ведут к материалам издателей, а не к копиям в уроке.',
    'BAĞYT оқу мәтіні. Төмендегі сілтемелер сабақтағы көшірмелерге емес, баспагер материалдарына апарады.')}</dd>
   <dt>{tr('Интерактив','Интерактив')}</dt><dd data-learning-material={activity}>
    {activity==='example'?tr('Схема или таблица составлена для упражнения. Сверь свой вывод с условиями, а не с реальными наблюдениями.',
      'Сызба не кесте жаттығу үшін жасалды. Қорытындыңды нақты бақылаулармен емес, есептің шартымен салыстыр.'):
     activity==='source-comparison'?tr('BAĞYT сопоставляет карточки источников. Сами материалы открываются у издателей.',
      'BAĞYT дереккөз карточкаларын салыстырады. Материалдардың өзі баспагер сайтында ашылады.'):
     activity==='reading'?tr('BAĞYT показывает учебные примеры пересказа, не фрагменты романа.',
      'BAĞYT роман үзінділерін емес, мазмұндаудың оқу мысалдарын көрсетеді.'):
     tr('Учебная модель BAĞYT. Её вывод зависит от выбранных условий и не является измерением реального объекта.',
      'BAĞYT оқу моделі. Нәтиже таңдалған шарттарға тәуелді және нақты нысанды өлшеу болып саналмайды.')}</dd>
   {origin.data&&<><dt>{tr('Числовые данные','Сандық деректер')}</dt>
    <dd data-learning-material={origin.data}>{origin.data==='classroom'?
     tr('Данные составлены для учебного примера. Это не полевые или лабораторные измерения.',
      'Деректер оқу мысалы үшін құрастырылған. Бұл даладағы не зертханадағы өлшеулер емес.'):
     tr('В расчёте использованы приближённые справочные значения. Источники показаны ниже.',
      'Есепте анықтамалық шамалардың жуық мәндері қолданылды. Дереккөздер төменде көрсетілген.')}</dd></>}
   {media&&<><dt>{tr('Видео','Бейне')}</dt><dd data-learning-material={media.kind}>
    <a href={media.source} referrerPolicy="no-referrer">{media.author}</a>{' · '}{media.kind==='official-stream'?
     tr('официальный поток только по запросу; английский язык','сұрау бойынша ашылатын ресми бейне; ағылшын тілінде'):
     media.kind==='original-local'?
      tr('оригинальная учебная схема BAĞYT без звука, подписи RU/KK','BAĞYT жасаған дыбыссыз оқу сызбасы, жазбалары қазақша және орысша'):
      tr('локальная копия материала, который USGS пометил Public Domain','USGS Public Domain деп белгілеген материалдың жергілікті көшірмесі')}</dd>
    {media.extra&&<dd><a href={media.extra} referrerPolicy="no-referrer">NASA Goddard · Moon Phase and Libration</a></dd>}
    {media.cover&&<><dt>{tr('Изображение на обложке','Мұқабадағы сурет')}</dt><dd data-learning-material="map">
     <a href={media.cover} referrerPolicy="no-referrer">NASA SVS / LROC · Ernie Wright, Noah Petro</a>
    </dd></>}</>}
  </dl>
  {origin.sources.length>0&&<>
   <p>{tr('Ссылки на источники. Их доступность в сети не проверяется автоматически.',
    'Дереккөз сілтемелері. Олардың желіде қолжетімділігі автоматты түрде тексерілмейді.')}</p>
   <ul>{origin.sources.map(s=><li key={s.href}><a href={s.href} referrerPolicy="no-referrer" data-learning-citation={s.publisher}>
    {typeof s.title==='string'?s.title:textFor(s.title,locale)}</a>{s.credit&&' · '+textFor(s.credit,locale)}</li>)}</ul>
  </>}
  {(origin.missingSource||origin.missingMedia)&&<p role="status" data-learning-citation-unavailable>
   {tr('У части материалов нет надёжной ссылки или сведений о происхождении. Такие материалы не выдаются за подтверждённый источник.',
    'Кейбір материалдардың сенімді сілтемесі не шыққан жері туралы мәліметі жоқ. Олар расталған дереккөз ретінде көрсетілмейді.')}</p>}
 </details>;
}

export function UnitNote({contract,locale,id}){
 const tr=(ru,kk)=>locale==='kk'?kk:ru,fmt=new Intl.NumberFormat(locale==='kk'?'kk-KZ':'ru-RU',{maximumFractionDigits:12});
 return <p id={id} data-learning-unit-note>
  {tr('Допустимые единицы','Рұқсат етілген бірліктер')}: {contract.display.map(u=>textFor(u,locale)).join(' · ')}.{' '}
  {contract.integer?tr('Только целое число от нуля.','Тек нөлден басталатын бүтін сан.'):
   contract.tolerance>0?tr('Допуск','Рұқсат етілген ауытқу')+' ±'+fmt.format(contract.tolerance)+' '+textFor(contract.base,locale)+'.':
    tr('Нужен точный ответ.','Дәл жауап қажет.')}{' '}
  {tr('Число без единицы считается в','Бірліксіз сан мына бірлікте есептеледі:')} {textFor(contract.base,locale)}.
 </p>;
}

// Shown after a bare-number answer was graded: it still counts, but the unit is recommended.
export function UnitTip({contract,locale,value,correct}){
 const tr=(ru,kk)=>locale==='kk'?kk:ru,base=textFor(contract.base,locale),sample=`«${value.trim()} ${base}»`;
 const units=contract.display.map(u=>textFor(u,locale)).filter((u,i,a)=>a.indexOf(u)===i);
 const mixup=units.length>1?tr(`, и не перепутаешь ${units.join(' и ')}`,`, ${units.join(' мен ')} шатаспайды`):'';
 const other=units.find(u=>u!==base);
 return <p data-learning-unit-tip className="bagyt-learning__unit-tip">
  {correct?<>
   {tr(`Засчитано в ${base}.`,`${base} бірлігінде есептелді.`)}{' '}
   {tr(`Совет: пиши ответ с единицей, например ${sample}. Так сразу видно, что именно ты посчитал${mixup}.`,
    `Кеңес: жауапты бірлікпен жаз, мысалы ${sample}. Сонда не есептегенің бірден көрінеді${mixup}.`)}
  </>:<>
   {tr(`Число без единицы прочитано в ${base}.`,`Бірліксіз сан ${base} ретінде оқылды.`)}{' '}
   {other?tr(`Если ты считал в другой единице, допиши её, например «${value.trim()} ${other}».`,
    `Басқа бірлікпен есептесең, оны жаз, мысалы «${value.trim()} ${other}».`):''}
  </>}
 </p>;
}
