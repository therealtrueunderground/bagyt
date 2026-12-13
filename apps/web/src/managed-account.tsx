import { useEffect, useRef, useState } from 'react';
import { listGuestProjects, type ShelfEntry } from '@bagyt/project-store';
import { connectAccount, readManagedSession, syncFailureStatus, type SyncStatus } from '@bagyt/project-store/account';
import './managed-account.css';

type Account=Awaited<ReturnType<typeof connectAccount>>;
type Row={slot:string;title:string;revision:number};
const words={
 ru:{
  title:'Перенос гостевых работ', qa:'Изолированная проверка. Используй только вымышленные данные.',
  help:'Передаются только отмеченные сохранённые копии, оригиналы остаются на устройстве. Обмен работает, пока открыт этот экран.',
  start:'Включить обмен', retry:'Проверить снова', stop:'Отключить в этой вкладке', noRows:'Нет сохранённых работ для переноса.',
  local:'Выбери гостевые работы', remote:'Работы учётной записи', send:'Перенести выбранные работы', destination:'Подтверждённый тестовый профиль',
  fail:'Не удалось выполнить действие. Гостевые работы не изменены.',
  status:{idle:'Обмен не включён.',checking:'Проверка доступа…',current:'Обмен включён. Нет работ в очереди.',
   queued:'Копии в очереди.',offline:'Нет связи. Копии остаются на устройстве.',conflict:'Есть разные версии; ни одна не перезаписана.',
   upgrade:'Версии BAĞYT и сервера несовместимы. Работы и очередь остались на устройстве. Повтори после обновления.',
   tabs:'Закрой другие вкладки BAĞYT и повтори. Локальные работы не изменены.',
   blocked:'Доступ закрыт. Обмен остановлен.',closed:'Обмен остановлен.'}
 },
 kk:{
  title:'Қонақ жұмыстарын көшіру', qa:'Оқшауланған тексеріс. Тек ойдан шығарылған деректерді қолдан.',
  help:'Тек белгіленген сақтаулы көшірмелер жіберіледі, түпнұсқалар құрылғыда қалады. Алмасу осы экран ашық тұрғанда жұмыс істейді.',
  start:'Алмасуды қосу', retry:'Қайта тексеру', stop:'Осы қойындыда ажырату', noRows:'Көшіретін сақтаулы жұмыс жоқ.',
  local:'Қонақ жұмыстарын таңда', remote:'Тіркелгідегі жұмыстар', send:'Таңдалған жұмыстарды көшіру', destination:'Расталған сынақ профилі',
  fail:'Әрекет орындалмады. Қонақ жұмыстары өзгеріссіз қалды.',
  status:{idle:'Алмасу қосылмаған.',checking:'Рұқсат тексеріліп жатыр…',current:'Алмасу қосылды. Кезекте жұмыс жоқ.',
   queued:'Көшірмелер кезекте.',offline:'Байланыс жоқ. Көшірмелер құрылғыда қалады.',conflict:'Нұсқалар әртүрлі, ешқайсысының үстінен жазылған жоқ.',
   upgrade:'BAĞYT пен сервер нұсқалары үйлеспейді. Жұмыстар мен кезек құрылғыда қалды. Жаңартқан соң қайталап көр.',
   tabs:'BAĞYT-тың басқа қойындыларын жауып, қайталап көр. Құрылғыдағы жұмыстар өзгерген жоқ.',
   blocked:'Рұқсат жабылды. Алмасу тоқтады.',closed:'Алмасу тоқтады.'}
 }
};

export default function ManagedAccount({lang}:{lang:'ru'|'kk'}) {
 const t=words[lang];
 const handle=useRef<Account|null>(null);
 const epoch=useRef(0);
 const [status,setStatus]=useState<SyncStatus|'idle'>('idle');
 const [rows,setRows]=useState<Row[]>([]);
 const [remote,setRemote]=useState<Row[]>([]);
 const [selected,setSelected]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 const [active,setActive]=useState(false);
 const [destination,setDestination]=useState('');
 useEffect(()=>()=>{++epoch.current;handle.current?.close();},[]);
 const usable=(row:ShelfEntry):row is Row=>row.title!==null&&row.revision!==null;
 function stop(){
  ++epoch.current;handle.current?.close();handle.current=null;
  setRows([]);setRemote([]);setSelected([]);setDestination('');setActive(false);setStatus('closed');setBusy(false);setFailed(false);
 }
 async function start(){
  const run=++epoch.current;
  setBusy(true);setFailed(false);setStatus('checking');
  try{
   const target=await readManagedSession();
   if(run!==epoch.current)return;
   const guest=(await listGuestProjects()).filter(usable);
   if(run!==epoch.current)return;
   const account=await connectAccount(target,next=>{
    if(run!==epoch.current)return;
    setStatus(next);
    if(next==='blocked'||next==='closed'||next==='upgrade'||next==='tabs'){
     setRemote([]);setRows([]);setSelected([]);setDestination('');setActive(false);handle.current=null;return;
    }
    if(next==='current'||next==='conflict'){
     const pending=handle.current?.list();
     void pending?.then(works=>{if(run===epoch.current&&handle.current)setRemote(works)},()=>{});
    }
   });
   if(run!==epoch.current){account.close();return;}
   handle.current=account;setRows(guest);setDestination(target.workspace.slice(-4).toUpperCase());setActive(true);
  }catch(error){
   if(run===epoch.current){
    const reason=syncFailureStatus(error);
    setStatus(reason);setFailed(reason==='blocked');
   }
  }
  finally{if(run===epoch.current)setBusy(false);}
 }
 async function transfer(){
  const current=handle.current;
  if(!current||!selected.length||busy)return;
  const run=epoch.current;
  setBusy(true);setFailed(false);
  try{
   await current.importGuest(rows.filter(p=>selected.includes(p.slot)).map(({slot,revision})=>({slot,revision})));
   if(run===epoch.current)setSelected([]);
  }catch{if(run===epoch.current)setFailed(true);}
  finally{if(run===epoch.current)setBusy(false);}
 }
 return <section className="managed-account" aria-labelledby="managed-account" data-managed-account>
  <h2 id="managed-account">{t.title}</h2><p><strong>{t.qa}</strong></p><p>{t.help}</p>
  <p role="status" data-managed-status={status}>{t.status[status]}</p>
  {failed&&<p role="alert">{t.fail}</p>}
  {active?<><p data-managed-destination>{t.destination} · <bdi>{destination}</bdi></p><fieldset><legend>{t.local}</legend>{rows.length?rows.map(row=><label key={row.slot}>
   <input type="checkbox" data-managed-pick checked={selected.includes(row.slot)}
    disabled={busy||selected.length>=16&&!selected.includes(row.slot)}
    onChange={e=>setSelected(e.currentTarget.checked?[...selected,row.slot]:selected.filter(id=>id!==row.slot))}/>
   <span dir="auto">{row.title} <small>· v{row.revision}</small></span>
  </label>):<p>{t.noRows}</p>}</fieldset>
  <div className="managed-actions"><button type="button" className="v1-btn v1-primary" data-managed-transfer
   disabled={busy||!selected.length} onClick={()=>void transfer()}>{t.send}</button>
   <button type="button" className="v1-btn" data-managed-stop onClick={stop}>{t.stop}</button></div>
  {remote.length>0&&<><h3>{t.remote}</h3><ul data-managed-remote>{remote.map(row=><li key={row.slot} dir="auto">{row.title}</li>)}</ul></>}
  </>:<button type="button" className="v1-btn v1-primary" data-managed-start disabled={busy} onClick={()=>void start()}>{status==='tabs'||status==='upgrade'?t.retry:t.start}</button>}
 </section>;
}
