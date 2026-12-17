import {useMemo,useState} from 'react'
import {descendants} from './spatial-geometry'
import {inspectMechanicalPair,mechanicalPorts,type MechanicalAlignment} from './spatial-ports'
import type {SpatialNode} from './spatial-envelope'

type Result=MechanicalAlignment['kind']
export function SpatialPortPanel({language,moving,nodes,editable,onAlign,onDisconnect}:{
 language:'ru'|'kk';moving:SpatialNode;nodes:SpatialNode[];editable:boolean;
 onAlign:(from:string,toId:string,to:string)=>Result;onDisconnect:()=>boolean;
}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk,i=language==='ru'?0:1
 const source=useMemo(()=>mechanicalPorts(moving),[moving])
 const [from,setFrom]=useState(source[0]?.id??'')
 const sourceId=source.some(port=>port.id===from)?from:source[0]?.id
 const targets=useMemo(()=>{
  if(!source.length)return []
  const unavailable=descendants(nodes,[moving.id,...nodes.filter(n=>n.hidden).map(n=>n.id)])
  return nodes.filter(n=>!unavailable.has(n.id)).flatMap(n=>mechanicalPorts(n).map(port=>({n,port,key:n.id+':'+port.id})))
 },[nodes,moving.id,source.length])
 const [to,setTo]=useState(''),[result,setResult]=useState<Result>()
 const recorded=useMemo(()=>inspectMechanicalPair(nodes,moving),[nodes,moving])
 const shownResult=result==='aligned'&&recorded?.kind!=='aligned'?undefined:result
 if(!source.length&&!recorded)return null
 const selected=targets.find(option=>option.key===to)
 const descriptions:Record<Result,string>={
  aligned:t('Точки крепления совмещены.','Бекіту нүктелері беттестірілді.'),
  unavailable:t('Один из портов больше недоступен.','Порттардың бірі енді қолжетімді емес.'),
  profile:t('Порты несовместимы: нужны штифт и гнездо одного типа.','Порттар үйлеспейді: сұққыш пен ұя бір типті болуы керек.'),
  direction:t('Поверни деталь: поверхности портов должны смотреть навстречу друг другу (допуск 3°).','Бөлшекті бұр: порт беттері бір-біріне қарауы керек (ауытқу 3°-тан аспасын).'),
  range:t('Порт вне допустимой области перемещения. Ничего не передвинуто.','Порт жылжытудың рұқсатты аумағынан тыс. Ештеңе жылжыған жоқ.'),
 }
 return <details className="sp-block sp-mates" data-sp-mechanical>
  <summary>{t('Механические порты','Механикалық порттар')}</summary>
  <p>{t('Точное совмещение и запись пары. После перемещения детали проверяет расхождение, не передвигая ничего автоматически. Не создаёт шарнир или связь программы.','Бекіту нүктелерін беттестіреді және жұпты сақтайды. Бөлшек жылжыса, аралықты көрсетеді, бірақ ештеңені автоматты түрде жылжытпайды. Топса не бағдарлама байланысы құрылмайды.')}</p>
  {recorded&&<section className="sp-pair" data-sp-pair-state={recorded.kind}>
   <p>{t('Сохранённая пара','Сақталған жұп')}: {recorded.label||'—'} · {recorded.kind==='aligned'?t('совмещена','беттестірілген'):
    recorded.kind==='offset'?t('точки разошлись','нүктелер алшақтаған'):
    recorded.kind==='direction'?t('изменился угол','бұрыш өзгерген'):
    recorded.kind==='profile'?t('профили не совпадают','профильдер сәйкес емес'):t('порт недоступен','порт қолжетімді емес')}.
    {'shift' in recorded&&recorded.shift!==undefined&&<output data-sp-pair-gap={recorded.shift}> {new Intl.NumberFormat(language,{maximumFractionDigits:6}).format(recorded.shift)} {t('м','м')}</output>}
   </p>
   <div className="sp-port-actions">
    {recorded.kind==='offset'&&moving.mate?.target&&<button type="button" data-sp-pair-realign disabled={!editable} onClick={()=>{
     const saved=moving.mate;if(saved?.target)setResult(onAlign(saved.source,saved.target,saved.destination))
    }}>{t('Совместить сохранённую пару','Сақталған жұпты беттестіру')}</button>}
    <button type="button" data-sp-pair-disconnect disabled={!editable} onClick={()=>{if(onDisconnect())setResult(undefined)}}>
     {t('Убрать запись пары','Жұп жазбасын алып тастау')}
    </button>
   </div>
  </section>}
  {!source.length?<p>{t('Добавь порт выбранной детали или убери недоступную запись пары.','Таңдалған бөлшекке порт қос немесе қолжетімсіз жұп жазбасын алып таста.')}</p>:
    !targets.length?<p>{t('Добавь другую деталь с механическим портом.','Механикалық порты бар басқа бөлшек қос.')}</p>:
   <fieldset disabled={!editable}>
    <label>{t('Порт выбранной детали','Таңдалған бөлшектің порты')}
     <select data-sp-mate-source value={sourceId} onChange={e=>{setFrom(e.target.value);setResult(undefined)}}>
      {source.map(port=><option key={port.id} value={port.id}>{port.title[i]}</option>)}
     </select>
    </label>
    <label>{t('Крепление второй детали','Екінші бөлшектің бекітпесі')}
     <select data-sp-mate-target value={selected?.key??''} onChange={e=>{setTo(e.target.value);setResult(undefined)}}>
      <option value="">{t('Выбери порт','Портты таңда')}</option>
      {targets.map(({n,port,key})=><option key={key} value={key}>{n.name} · {port.title[i]}</option>)}
     </select>
    </label>
    <button type="button" data-sp-mate-apply disabled={!selected} onClick={()=>{
     if(selected&&sourceId)setResult(onAlign(sourceId,selected.n.id,selected.port.id))
    }}>{t('Совместить порты','Порттарды беттестіру')}</button>
   </fieldset>}
  {shownResult&&<p role={shownResult==='aligned'?'status':'alert'} data-sp-mate-status={shownResult}>{descriptions[shownResult]}</p>}
 </details>
}
