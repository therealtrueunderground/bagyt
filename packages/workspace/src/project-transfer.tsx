import {useLayoutEffect,useRef,useState} from 'react'
import {MAX_PROJECT_BYTES,decodeProject,type Project} from '@bagyt/project-domain'
import './project-transfer.css'

export const PROJECT_FILE_LIMIT=MAX_PROJECT_BYTES
const copy={
  ru:{share:'Получить копию JSON',bring:'Вставить JSON',data:'Данные проекта JSON',select:'Выбрать весь текст',
    help:'Выдели текст и скопируй его системной командой. Оригинал останется здесь. Копия может содержать твои заметки.',
    paste:'Вставь весь JSON. На следующем шаге проверь, что копия открывается отдельной работой.',
    next:'Проверить JSON',close:'Закрыть',bad:'Проект не прочитан. Проверь, что текст скопирован целиком и не превышает 1 МиБ.'},
  kk:{share:'JSON көшірмесін алу',bring:'JSON мәтінін кірістіру',data:'Жобаның JSON деректері',select:'Барлық мәтінді белгілеу',
    help:'Мәтінді белгілеп, жүйелік пәрменмен көшір. Түпнұсқа осында қалады. Көшірмеде жазбаларың болуы мүмкін.',
    paste:'JSON мәтінін толық кірістір. Келесі қадамда көшірменің бөлек жоба болып ашылатынын тексер.',
    next:'JSON деректерін тексеру',close:'Жабу',bad:'Жоба оқылмады. Мәтін толығымен көшірілгенін және 1 МиБ-тан аспайтынын тексер.'},
}
type Props<T>={lang:keyof typeof copy;document:string|null;close:()=>void;
  exportLabels?:{title:string;description:string;field:string}
} & (
  | {decode?:never;onImport:(project:Project)=>void}
  | {decode:(raw:string)=>T;onImport:(project:T)=>void;fileName?:string}
)

export function ProjectTransfer<T=Project>(props:Props<T>){
  const {lang,document,close}=props
  const t=copy[lang],exporting=document!==null
  const dialog=useRef<HTMLDialogElement>(null),field=useRef<HTMLTextAreaElement>(null)
  const [invalid,setInvalid]=useState(false)
  const [reading,setReading]=useState(false)
  useLayoutEffect(()=>{
    const node=dialog.current
    if(node&&!node.open)node.showModal()
    return ()=>node?.close()
  },[])
  function submit(){
    const text=field.current?.value??''
    try{
      if(!text||text.length>PROJECT_FILE_LIMIT||new TextEncoder().encode(text).length>PROJECT_FILE_LIMIT)throw new Error()
      if(props.decode)props.onImport(props.decode(text))
      else props.onImport(decodeProject(text))
    }catch{setInvalid(true);field.current?.focus()}
  }
  async function readFile(file?:File){
    if(!file||!field.current)return
    setReading(true)
    field.current.value=''
    try{
      if(file.size>PROJECT_FILE_LIMIT)throw new Error()
      const raw=await file.text()
      if(field.current){field.current.value=raw;setInvalid(false)}
    }catch{setInvalid(true)}
    finally{setReading(false)}
  }
  function download(){
    if(!props.decode||!props.fileName||!document)return
    const url=URL.createObjectURL(new Blob([document],{type:'application/json'}))
    const a=window.document.createElement('a')
    a.href=url;a.download=props.fileName;window.document.body.append(a);a.click();a.remove()
    window.setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  return <dialog className="modal project-transfer" ref={dialog} aria-labelledby="project-transfer-title"
    onCancel={e=>{e.preventDefault();close()}}>
    <h2 id="project-transfer-title">{exporting?(props.exportLabels?.title??t.share):t.bring}</h2>
    <p>{exporting?(props.exportLabels?.description??t.help):t.paste}</p>
    {props.decode&&!exporting&&<label>{lang==='ru'?'Выбрать файл JSON':'JSON файлын таңдау'}
      <input type="file" accept=".json,application/json" disabled={reading} onChange={e=>void readFile(e.target.files?.[0])}/>
    </label>}
    <label>{exporting?(props.exportLabels?.field??t.data):t.data}<textarea ref={field} data-transfer-json readOnly={exporting||reading} defaultValue={document??''}
      autoCapitalize="off" spellCheck={false} aria-invalid={invalid} onChange={()=>setInvalid(false)}/></label>
    {invalid&&<p role="alert">{t.bad}</p>}
    <div><button type="button" className="btn secondary" onClick={close}>{t.close}</button>
      {props.decode&&props.fileName&&exporting&&<button type="button" className="btn secondary" onClick={download}>
        {lang==='ru'?'Скачать файл':'Файлды жүктеу'}
      </button>}
      {exporting?<button type="button" className="btn solid" onClick={()=>{field.current?.focus();field.current?.select()}}>{t.select}</button>
        :<button type="button" className="btn solid" data-transfer-submit disabled={reading} onClick={submit}>{t.next}</button>}
    </div>
  </dialog>
}
