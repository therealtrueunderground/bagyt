import {useEffect, useRef, useState} from 'react'
import type {Language} from './model'
import {earthClock, earthText, readEarth, type EarthMode} from './earth-model'
import {bookmarkPrefix, forgetView, savedViews, saveView, type EarthBookmark} from './earth-view'

type Props={
  lang:Language
  labels:Record<EarthMode,string>
  view:EarthBookmark
  onOpen:(view:EarthBookmark)=>void
}

export function EarthBookmarks({lang,labels,view,onOpen}:Props) {
  const t=(ru:string,kk:string)=>lang==='ru'?ru:kk
  const [shelf,setShelf]=useState(savedViews)
  const [confirm,setConfirm]=useState('')
  const [notice,setNotice]=useState<{kind:ReturnType<typeof saveView> | 'removed' | 'changed';raw:string}>()
  const list=useRef<HTMLDetailsElement>(null)
  const save=useRef<HTMLButtonElement>(null)
  const messages={
    saved:t('Вид добавлен на этом устройстве.','Көрініс осы құрылғыға қосылды.'),
    duplicate:t('Этот вид уже в закладках.','Бұл көрініс бетбелгілерде бар.'),
    full:t('Уже 8 закладок. Чтобы добавить новую, убери одну из списка.',
      '8 бетбелгі бар. Жаңасын қосу үшін тізімнен біреуін алып таста.'),
    failed:t('Не удалось сохранить закладку.','Бетбелгіні сақтау мүмкін болмады.'),
    removed:t('Закладка удалена.','Бетбелгі өшірілді.'),
    changed:t('Закладки изменились или недоступны. Проверь список.','Бетбелгілер өзгерді немесе қолжетімсіз. Тізімді тексер.'),
  }
  useEffect(()=>{
    function refresh(event:StorageEvent) {
      if (event.key!==null && !event.key.startsWith(bookmarkPrefix)) return
      setShelf(savedViews())
      setConfirm('')
      setNotice(undefined)
    }
    window.addEventListener('storage',refresh)
    return ()=>window.removeEventListener('storage',refresh)
  },[])
  const {number,coords}=earthText(lang)
  function caption({state,frame}:EarthBookmark) {
    const {place,layer}=readEarth(state)
    const name=place?t(place[2],place[3]):coords(state)
    const detail=state.mode==='motion'?number(state.day)+'/365 · '+earthClock(state.hour)+' · '+number(state.tilt)+'°':
      layer?layer.name[lang]+(state.mode==='atmosphere'&&state.air!==4?' · '+number(state.alt)+' км':''):''
    return [labels[state.mode],name,detail,number(frame.camera.zoom)+'×'].filter(Boolean).join(' · ')
  }
  const raw=JSON.stringify(view)
  function refresh(kind:NonNullable<typeof notice>['kind']) {
    setNotice({kind,raw})
    setConfirm('')
    setShelf(savedViews())
    if (list.current) list.current.open=true
  }
  return <div className="be-bookmarks">
    <button type="button" className="be-earth-toggle" data-earth-bookmark ref={save}
      onClick={()=>refresh(saveView(view))}>{t('Запомнить вид здесь','Көріністі осында сақтау')}</button>
    <details ref={list}>
      <summary data-earth-bookmarks={shelf.entries.length}>{t('Мои закладки','Бетбелгілерім')} · {shelf.entries.length}</summary>
      <small>{t('Только в этом профиле на устройстве. В аудиогид и на другие устройства закладки не переносятся.',
        'Тек осы құрылғыдағы осы профильде қалады. Аудиогидке және басқа құрылғыларға берілмейді.')}</small>
      {shelf.status!=='ready'&&<small role="alert">{shelf.status==='unavailable'?
        t('Хранилище недоступно.','Сақтау орны қолжетімсіз.'):
        t('Неизвестные закладки оставлены без изменений.','Белгісіз бетбелгілер өзгертілмеді.')}</small>}
      {shelf.entries.map((entry,i)=><div className="be-bookmark" key={entry.key}>
        <button type="button" data-earth-recall={i} className="be-earth-toggle" onClick={e=>{
          onOpen(entry.view)
          setConfirm('')
          setNotice(undefined)
          const stage=e.currentTarget.closest('.be-earth-stage')
          const title=stage?.querySelector<HTMLElement>('[data-earth-mode="'+entry.view.state.mode+'"]')
          title?.focus({preventScroll:true})
          title?.scrollIntoView({block:'start',behavior:'instant'})
        }}>{caption(entry.view)}</button>
        {confirm===entry.key ? <>
          <button type="button" data-earth-remove={i} className="be-earth-toggle" onClick={()=>{
            refresh(forgetView(entry)?'removed':'changed')
            save.current?.focus({preventScroll:true})
          }}>{t('Да, убрать','Иә, алып тастау')}</button>
          <button type="button" className="be-earth-toggle" onClick={()=>setConfirm('')}>{t('Отмена','Бас тарту')}</button>
        </> : <button type="button" data-earth-forget={i} className="be-earth-toggle" onClick={()=>setConfirm(entry.key)}
          aria-label={t('Убрать закладку: ','Бетбелгіні алып тастау: ')+caption(entry.view)}>{t('Убрать','Алып тастау')}</button>}
      </div>)}
    </details>
    <span role="status">{notice?.raw===raw && messages[notice.kind]}</span>
  </div>
}
