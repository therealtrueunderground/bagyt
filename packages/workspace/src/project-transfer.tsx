import {useId,useLayoutEffect,useRef,useState} from 'react'
import {MAX_PROJECT_BYTES,decodeProject,type Project} from '@bagyt/project-domain'
import './project-transfer.css'

export const PROJECT_FILE_LIMIT=MAX_PROJECT_BYTES
const copy={
  ru:{share:'Получить копию JSON',bring:'Открыть копию JSON',data:'Данные проекта JSON',select:'Выбрать весь текст',
    help:'Выдели текст и скопируй его системной командой. Оригинал останется здесь. Копия может содержать твои заметки.',
    paste:'Выбери файл или вставь весь JSON. На следующем шаге проверь, что копия открывается отдельной работой.',
    next:'Проверить JSON',close:'Закрыть',empty:'Нет данных для проверки. Вставь полный JSON.',
    limit:'Размер превышает 1 МиБ. Выбери файл меньшего размера.',
    invalid:'Не удалось прочитать проект. Проверь, что JSON полный и получен из нужного инструмента.',
    read:'Браузер не смог открыть выбранный файл. Выбери его снова или вставь текст.',
    download:'Файл не создан. Выдели текст и скопируй его системной командой.',
    unchanged:'Текст в поле не изменился.',reading:'Чтение файла…'},
  kk:{share:'JSON көшірмесін алу',bring:'JSON көшірмесін ашу',data:'Жобаның JSON деректері',select:'Барлық мәтінді белгілеу',
    help:'Мәтінді белгілеп, жүйелік пәрменмен көшір. Түпнұсқа осында қалады. Көшірмеде жазбаларың болуы мүмкін.',
    paste:'Файлды таңда немесе JSON мәтінін толық кірістір. Келесі қадамда көшірменің бөлек жоба болып ашылатынын тексер.',
    next:'JSON деректерін тексеру',close:'Жабу',empty:'Тексеретін дерек жоқ. Толық JSON мәтінін кірістір.',
    limit:'Көлемі 1 МиБ-тан асады. Көлемі шағын файлды таңда.',
    invalid:'Жоба оқылмады. JSON толық екенін және тиісті құралдан алынғанын тексер.',
    read:'Браузер таңдалған файлды аша алмады. Оны қайта таңда немесе мәтінді кірістір.',
    download:'Файл жасалмады. Мәтінді белгілеп, жүйелік пәрменмен көшір.',
    unchanged:'Өрістегі мәтін өзгерген жоқ.',reading:'Файл оқылып жатыр…'},
}
type Props<T>={lang:keyof typeof copy;document:string|null;close:()=>void;
  exportLabels?:{title:string;description:string;field:string}
} & (
  | {decode?:never;onImport:(project:Project)=>void}
  | {decode:(raw:string)=>T;onImport:(project:T)=>void;fileName?:string}
)
type TextProblem='limit'|'empty'
type Problem={kind:TextProblem|'invalid'|'read'|'download';source:'text'|'file'|'export'}

function checkText(text:string):TextProblem|null{
  if(text.length>PROJECT_FILE_LIMIT||new TextEncoder().encode(text).length>PROJECT_FILE_LIMIT)return 'limit'
  return text.trim().length?null:'empty'
}
export function ProjectTransfer<T=Project>(props:Props<T>){
  const {lang,document,close}=props
  const t=copy[lang],exporting=document!==null
  const id=useId(),dialog=useRef<HTMLDialogElement>(null),field=useRef<HTMLTextAreaElement>(null)
  const [problem,setProblem]=useState<Problem|null>(null)
  const [reading,setReading]=useState(false)
  useLayoutEffect(()=>{
    const node=dialog.current
    if(node&&!node.open)node.showModal()
    return ()=>node?.close()
  },[])
  function submit(){
    const text=field.current?.value??'',issue=checkText(text)
    if(issue){setProblem({source:'text',kind:issue});field.current?.focus();return}
    try{
      if(props.decode)props.onImport(props.decode(text))
      else props.onImport(decodeProject(text))
    }catch{setProblem({source:'text',kind:'invalid'});field.current?.focus()}
  }
  async function readFile(input:HTMLInputElement){
    const file=input.files?.[0]
    if(!file||!field.current)return
    setReading(true);setProblem(null)
    try{
      if(file.size>PROJECT_FILE_LIMIT){setProblem({source:'file',kind:'limit'});return}
      let raw:string
      try{raw=await file.text()}
      catch{if(field.current)setProblem({source:'file',kind:'read'});return}
      if(!field.current)return
      const issue=checkText(raw)
      if(issue){setProblem({source:'file',kind:issue});return}
      try{
        // Validate before replacing unsubmitted text; the Import action still
        // performs the normal decoding and is the only path calling onImport.
        if(props.decode)props.decode(raw)
        else decodeProject(raw)
      }catch{setProblem({source:'file',kind:'invalid'});return}
      field.current.value=raw;field.current.focus()
    }finally{
      input.value=''
      if(field.current)setReading(false)
    }
  }
  function selectText(){field.current?.focus();field.current?.select()}
  function download(){
    if(!props.decode||!props.fileName||!document)return
    setProblem(null)
    try{
      const url=URL.createObjectURL(new Blob([document],{type:'application/json'}))
      const a=window.document.createElement('a')
      a.href=url;a.download=props.fileName
      try{window.document.body.append(a);a.click()}
      finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000)}
    }catch{setProblem({source:'export',kind:'download'})}
  }
  return <dialog className="modal project-transfer" ref={dialog} aria-labelledby={id+'-title'} aria-describedby={id+'-hint'}
    onCancel={e=>{e.preventDefault();close()}}>
    <h2 id={id+'-title'}>{exporting?(props.exportLabels?.title??t.share):t.bring}</h2>
    <p id={id+'-hint'}>{exporting?(props.exportLabels?.description??t.help):t.paste}</p>
    {!exporting&&<label>{lang==='ru'?'Выбрать файл JSON':'JSON файлын таңдау'}
      <input data-transfer-file type="file" accept=".json,application/json" disabled={reading}
       aria-invalid={problem?.source==='file'} aria-describedby={problem?.source==='file'?id+'-problem':undefined}
       onChange={e=>void readFile(e.currentTarget)}/>
    </label>}
    <label>{exporting?(props.exportLabels?.field??t.data):t.data}<textarea ref={field} data-transfer-json readOnly={exporting||reading} defaultValue={document??''}
      autoCapitalize="off" spellCheck={false} aria-invalid={problem?.source==='text'}
      aria-describedby={problem?.source==='text'?id+'-problem':undefined} onChange={()=>setProblem(null)}/></label>
    {reading&&<p role="status">{t.reading}</p>}
    {problem&&<div className="transfer-problem" id={id+'-problem'} role="alert" data-transfer-error={problem.kind}>
     <p>{t[problem.kind]}</p>{problem.source==='file'&&<p>{t.unchanged}</p>}
    </div>}
    <div className="transfer-actions"><button type="button" className="btn secondary" onClick={close}>{t.close}</button>
      {props.decode&&props.fileName&&exporting&&<button type="button" className="btn secondary" onClick={download}>
        {lang==='ru'?'Скачать файл':'Файлды жүктеу'}
      </button>}
      {exporting?<button type="button" className="btn solid" onClick={selectText}>{t.select}</button>
        :<button type="button" className="btn solid" data-transfer-submit disabled={reading} onClick={submit}>{t.next}</button>}
    </div>
  </dialog>
}
