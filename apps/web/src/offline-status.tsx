import {useEffect,useRef,useState} from 'react'

type Lang='ru'|'kk'
type State='checking'|'not-ready'|'ready'|'unsupported'|'repairing'|'repair-failed'
const copy={
 ru:{
  title:'Работа без интернета',
  checking:'Проверяем сохранённые файлы…',
  'not-ready':'Автономная работа пока не подтверждена. Открой приложение с интернетом и дождись проверки.',
  repairing:'Загружаем недостающие файлы…',
  'repair-failed':'Не удалось загрузить все файлы. Подключись и попробуй снова. Сохранённые проекты не изменены.',
  repair:'Загрузить недостающие файлы',
  ready:'Файлы приложения сохранены в этом браузере.',
  unsupported:'В этом сеансе браузер не поддерживает подготовку к работе без интернета.',
  local:'Проекты, встроенные инструменты, тексты, заметки и локальные подсказки не требуют интернета после подготовки.',
  external:'Видеоматериалы и внешние ссылки требуют интернета. Доступность 3D зависит от устройства.',
  backup:'Файл проекта хранится отдельно от браузера только после экспорта.',
  details:'Что будет доступно без интернета',
  projects:'Открыть проекты',
 },
 kk:{
  title:'Интернетсіз жұмыс',
  checking:'Сақталған файлдарды тексеріп жатырмыз…',
  'not-ready':'Интернетсіз жұмыс істеу мүмкіндігі әлі расталмады. Қолданбаны интернетке қосылып аш та, тексеру аяқталғанша күт.',
  repairing:'Жетіспейтін файлдар жүктеліп жатыр…',
  'repair-failed':'Барлық файлды жүктеу мүмкін болмады. Интернетке қосылып, қайта көр. Сақталған жобалар өзгерген жоқ.',
  repair:'Жетіспейтін файлдарды жүктеу',
  ready:'Қолданба файлдары осы браузерде сақталды.',
  unsupported:'Бұл браузер сеансында интернетсіз жұмысқа дайындау мүмкін емес.',
  local:'Дайын болған соң жобаларға, кірістірілген құралдарға, мәтіндерге, жазбалар мен жергілікті нұсқауларға интернет қажет емес.',
  external:'Бейнематериалдар мен сыртқы сілтемелерге интернет керек. 3D мүмкіндігі құрылғыға байланысты.',
  backup:'Жоба файлы экспортталғаннан кейін ғана браузерден бөлек сақталады.',
  details:'Интернетсіз не қолжетімді',
  projects:'Жобаларды ашу',
 },
}

export function OfflineStatus({lang}:{lang:Lang}){
 const [state,setState]=useState<State>('checking')
 const [canRepair,setCanRepair]=useState(false)
 const retry=useRef(()=>{})
 useEffect(()=>{
  if(!window.isSecureContext||!('serviceWorker' in navigator)){setState('unsupported');return}
  const worker=navigator.serviceWorker
  let close=()=>{}, repairing=false
  function query(repair:boolean){
   close()
   repairing=repair
   const controller=worker.controller
   setCanRepair(!!controller)
   if(!controller){repairing=false;setState('not-ready');return}
   setState(repair?'repairing':'checking')
   const channel=new MessageChannel()
   const noResult=repair?'repair-failed':'not-ready'
   const timeout=window.setTimeout(()=>finish(noResult),repair?30000:1800)
   const dispose=()=>{window.clearTimeout(timeout);channel.port1.close()}
   close=dispose
   function finish(next:State){
    if(close!==dispose)return
    repairing=false;dispose();setState(next)
   }
   channel.port1.onmessage=({data})=>finish(data?.type==='bagyt-offline-reply-v1'&&data.complete===true?'ready':noResult)
   try{controller.postMessage({type:repair?'bagyt-offline-repair-v1':'bagyt-offline-check-v1'},[channel.port2])}
   catch{channel.port2.close();finish(noResult)}
  }
  function check(){if(!repairing)query(false)}
  function controllerChanged(){query(false)}
  function visible(){if(document.visibilityState==='visible')check()}
  retry.current=()=>query(true)
  check()
  worker.addEventListener('controllerchange',controllerChanged)
  window.addEventListener('online',check)
  document.addEventListener('visibilitychange',visible)
  return ()=>{
   close();close=()=>{};retry.current=()=>{}
   worker.removeEventListener('controllerchange',controllerChanged)
   window.removeEventListener('online',check)
   document.removeEventListener('visibilitychange',visible)
  }
 },[])
 const t=copy[lang]
 return <section className="web-settings web-offline" aria-labelledby="web-offline-title">
  <h2 id="web-offline-title">{t.title}</h2>
  <p role="status" data-offline-readiness={state}>{t[state]}</p>
  {canRepair&&['not-ready','repairing','repair-failed'].includes(state)&&
    <button className="v1-btn" type="button" data-offline-repair disabled={state==='repairing'} onClick={()=>retry.current()}>{t.repair}</button>}
  <a href="#projects" data-settings-projects>{t.projects} <span aria-hidden="true">→</span></a>
  <details className="offline-scope">
   <summary>{t.details}</summary>
   <p>{t.local}</p>
   <p>{t.external}</p>
   <p>{t.backup}</p>
  </details>
 </section>
}
