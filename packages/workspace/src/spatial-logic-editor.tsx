import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {PointerEvent, KeyboardEvent} from 'react';
import {compileSpatialProgram,createSpatialProgram,logicLanguages,logicPalette,logicPorts,logicSample,logicTruth,logicBindingWarnings} from './spatial-logic';
import type {LogicDiagnostic,LogicKind,LogicNode,SpatialProgram,LogicLanguage} from './spatial-logic';
import {StudioComponentShelf} from './studio-component-shelf';
import {applyLogicDiagrams,captureDiagram,diagramPlacementIssue,diagramPorts,legacyLogicComponentKey,logicComponentKey,
 logicDiagramRegistry,logicOriginLabel,readLegacyDiagrams,stockDiagrams,type DiagramPlacement,type LogicDiagram} from './studio-logic-components';
import {LogicComponentFacts,LogicComponentPreview} from './studio-logic-component-view';
import type {LibrarySelection} from './studio-components';
import './spatial-logic.css';

type Bits=Record<string,boolean>;
type DebugScan={tick:number;inputs?:Bits;outputs?:Bits};
type History={undo:()=>void;redo:()=>void;canUndo:boolean;canRedo:boolean};
type Props={onExplain?:(problem:LogicDiagnostic,trigger:HTMLButtonElement)=>void;scanSeconds?:number;history?:History;debugScan?:DebugScan;programEditable?:boolean;program:SpatialProgram;onChange:(p:SpatialProgram)=>void;language:'ru'|'kk';inputs?:Bits;outputs?:Bits;nodeSignals?:Bits;availableInputs?:string[];availableOutputs?:string[]};
const control=(k:LogicKind)=>['INPUT','CONTACT','NC','TRANSITION','STEP','INITIAL','OUTPUT'].includes(k);
const title:Record<LogicLanguage,string>={ST:'Structured Text',IL:'Instruction List',LD:'Ladder Diagram',FBD:'Function Block Diagram',SFC:'Sequential Function Chart',GATES:'Logic Gates'};
const shortLanguage:Record<LogicLanguage,[string,string]>={ST:['Текст','Мәтін'],IL:['Команды','Нұсқаулар'],
 LD:['Реле','Реле'],FBD:['Блоки','Блоктар'],SFC:['Шаги','Қадамдар'],GATES:['Логика','Логика']};
const paletteText={ru:{language:'Язык программы',example:'Загрузить пример',exampleTitle:'Заменить текущую программу?',back:'Отмена',reset:'Загрузить пример',blank:'Пустая программа',add:'Добавить блок',test:'Проверить',one:'Шаг проверки',resetTest:'Сброс проверки',diagnostics:'Диагностика',ok:'Ошибок синтаксиса и схемы нет',program:'Код программы',input:'Входы',output:'Выходы',nodes:'Сигналы блоков',canvas:'Схема программы',cancelWire:'Отмена связи',remove:'Удалить выбранное',selection:'Выделение: Shift + выбор блока',move:'Панорама: потяните фон',zoom:'Масштаб',fit:'Вписать схему',signal:'Сигнал',empty:'Нет назначенных сигналов',preset:'Такты / порог',port:'Вход',out:'Выход',switch:'Источник сигнала',complete:'Дополнение',testMode:'Проверка редактора: не меняет сцену',line:'Строка',select:'Выбрать блок'},kk:{language:'Бағдарлама тілі',example:'Мысалды жүктеу',exampleTitle:'Ағымдағы бағдарлама ауыстырылсын ба?',back:'Бас тарту',reset:'Мысалды жүктеу',blank:'Бос бағдарлама',add:'Блок қосу',test:'Тексеру',one:'Тексеру қадамы',resetTest:'Тексеруді ысыру',diagnostics:'Диагностика',ok:'Синтаксис пен сызбада қате жоқ',program:'Бағдарлама коды',input:'Кірістер',output:'Шығыстар',nodes:'Блок сигналдары',canvas:'Бағдарлама сызбасы',cancelWire:'Байланыстан бас тарту',remove:'Таңдалғанды жою',selection:'Таңдау: Shift + блокты таңдау',move:'Панорама: фонды сүйреңіз',zoom:'Масштаб',fit:'Сызбаны сыйдыру',signal:'Сигнал',empty:'Тағайындалған сигнал жоқ',preset:'Такт / шек',port:'Кіріс',out:'Шығыс',switch:'Сигнал көзі',complete:'Толықтыру',testMode:'Редакторды тексеру: көрініс өзгермейді',line:'Жол',select:'Блокты таңдау'}};
const limit=(x:number)=>Math.min(5000,Math.max(-5000,Math.round(x)));
const unique=(a:string[])=>Array.from(new Set(a));
const nameRE=/^[A-Z][A-Z0-9_]{0,23}$/;
function tokens(text:string){
 return text.split(/(\(\*[\s\S]*?\*\)|\/\/[^\n]*|\b(?:TRUE|FALSE|ANDN?|ORN?|NOT|XOR|LDN?|ST)\b|:=)/gi).map((x,i)=><span key={i} className={i%2?(x.startsWith('//')||x.startsWith('(*')?'sl-comment':'sl-token'):undefined}>{x}</span>);
}
export function SpatialLogicEditor({program,onChange,inputs={},outputs={},nodeSignals={},availableInputs,availableOutputs,language,scanSeconds=1/60,history,debugScan,programEditable=true,onExplain}:Props){

 const [wireNotice,setWireNotice]=useState('');
 const [linkFields,setLinkFields]=useState({from:'',to:'',port:0}),[linkNotice,setLinkNotice]=useState('');
 const tr=(ru:string,kk:string)=>language==='ru'?ru:kk;
 const back=useRef<SpatialProgram[]>([]), forward=useRef<SpatialProgram[]>([]);
 const [,setHistoryEpoch]=useState(0);const redraw=()=>setHistoryEpoch(n=>n+1);
 function commit(next:SpatialProgram){
  if(!programEditable||JSON.stringify(program)===JSON.stringify(next))return;
  if(!history){back.current=[...back.current.slice(-39),program];forward.current=[];redraw();}
  onChange(next);
 }
 function rewind(direction:'undo'|'redo'){
  if(!programEditable)return;
  if(history){if(direction==='undo'&&history.canUndo)history.undo();if(direction==='redo'&&history.canRedo)history.redo();return;}
  const from=direction==='undo'?back.current:forward.current,to=direction==='undo'?forward.current:back.current;
  const next=from.pop();if(next){to.push(program);redraw();onChange(next);}
 }
 const [groupName,setGroupName]=useState(''),[diagramIssue,setDiagramIssue]=useState<DiagramPlacement|null>(null);
 const [trace,setTrace]=useState<DebugScan[]>([]), [tracePaused,setTracePaused]=useState(false);
 useEffect(()=>{
  if(tracePaused||!debugScan)return;
  setTrace(rows=>rows.at(-1)?.tick===debugScan.tick?rows:debugScan.tick===0?[debugScan]:[...rows.slice(-15),debugScan]);
 },[debugScan?.tick,tracePaused]);
 const [expanded,setExpanded]=useState(false), modal=useRef<HTMLDialogElement>(null), toggle=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  const d=modal.current;if(!d)return;
  if(expanded&&!d.open)d.showModal();
  if(!expanded&&d.open){d.close();toggle.current?.focus();}
 },[expanded]);
 const t=paletteText[language],visual=!['ST','IL'].includes(program.language),languageDetail=useId(),linkDetail=useId();
 const ins=unique(availableInputs??['SENSOR']).filter(x=>nameRE.test(x)), outs=unique(availableOutputs??['MOTOR']).filter(x=>nameRE.test(x));
 const [selected,setSelected]=useState<string[]>([]), [wire,setWire]=useState<string|null>(null), [kind,setKind]=useState<LogicKind|null>(null);
 const [zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
 const [temp,setTemp]=useState<Record<string,{x:number;y:number}>>({});
 const [pending,setPending]=useState<LogicLanguage|null>(null);
 const [checked,setChecked]=useState(false),[sandbox,setSandbox]=useState(false),[probe,setProbe]=useState<Bits>({}),[testSignals,setTestSignals]=useState<Bits>({});
 const [hint,setHint]=useState(''),[prefix,setPrefix]=useState(''),[runEpoch,setRunEpoch]=useState(0);
 const canvas=useRef<HTMLDivElement>(null), editor=useRef<HTMLTextAreaElement>(null), overlay=useRef<HTMLPreElement>(null), gutter=useRef<HTMLPreElement>(null);
 const drag=useRef<{x:number;y:number;pan?:{x:number;y:number};positions?:LogicNode[];moved:boolean}|null>(null);
 const draft=useRef(temp);draft.current=temp;
 function fit(nodes:SpatialProgram['nodes']=program.nodes){
  const el=canvas.current;
  if(!el||!nodes.length){setPan({x:0,y:0});setZoom(1);return;}
  const a=Math.min(...nodes.map(n=>n.x)),b=Math.max(...nodes.map(n=>n.x+140)),c=Math.min(...nodes.map(n=>n.y)),d=Math.max(...nodes.map(n=>n.y+80));
  const z=Math.max(.4,Math.min(1,Math.floor(Math.min((el.clientWidth-32)/(b-a),(el.clientHeight-32)/(d-c))*10)/10));
  setZoom(z);setPan({x:Math.round((el.clientWidth-(b-a)*z)/2-a*z),y:Math.round((el.clientHeight-(d-c)*z)/2-c*z)});
 }
 const flags=useMemo(()=>compileSpatialProgram(program),[program]), run=useMemo(()=>flags.createRuntime(),[flags,runEpoch]);
 useEffect(()=>{setTestSignals({});setChecked(false);},[flags]);
 const alive=sandbox?testSignals:nodeSignals, visibleIn=sandbox?probe:inputs, visibleOut=sandbox?testSignals:outputs;
 const warned=useMemo(()=>logicBindingWarnings(program,ins,outs),[program,ins.join(':'),outs.join(':')]);
 const unbound=warned.filter(w=>w.kind==='input').map(w=>w.signal);
 const sandboxNames=unique([...ins,...unbound]);
 const examples=program.language==='ST'?['TRUE','FALSE','NOT','AND','OR','XOR',...ins,...outs]:['LD','LDN','AND','ANDN','OR','ORN','XOR','NOT','ST','TRUE','FALSE',...ins,...outs];
 const update=(id:string,p:Partial<LogicNode>)=>commit({...program,nodes:program.nodes.map(n=>n.id===id?{...n,...p}:n)});
 function switchLanguage(l:LogicLanguage){if(l===program.language)return;setPending(l);}
 function accept(l:LogicLanguage,blank=false){
  setPending(null);setSelected([]);setWire(null);setWireNotice('');setLinkFields({from:'',to:'',port:0});setLinkNotice('');setKind(null);setDiagramIssue(null);setPan({x:0,y:0});setZoom(1);setTestSignals({});
  const next=blank?{language:l,text:'',nodes:[],edges:[]}:logicSample(l,ins[0],outs[0]);commit(next);
  if(!blank)requestAnimationFrame(()=>fit(next.nodes));
 }
 function addBlock(){
  const k=kind??logicPalette(program.language)[0];if(!k||program.nodes.length>=80)return;
  let index=program.nodes.length+1; while(program.nodes.some(node=>node.id==='n'+index))index++; const id='n'+index;
  const preferred=(k==='OUTPUT'||k==='STEP')?outs[0]:ins[0];
  const n:LogicNode={id,kind:k,x:limit((50-pan.x)/zoom+(program.nodes.length%2)*172),y:limit((60-pan.y)/zoom+Math.floor(program.nodes.length/2)*90),
   ...(control(k)&&k!=='INITIAL'?{name:preferred??(k==='OUTPUT'||k==='STEP'?'MOTOR':'SENSOR')}:{}),...(k==='SWITCH'?{value:false}:{}),...(['TON','CTU'].includes(k)?{preset:2}:{})};
  setSelected([id]);commit({...program,nodes:[...program.nodes,n]});
 }
 const inputCount=(node:LogicNode)=>program.language==='SFC'?1:logicPorts(node.kind);
 function placeConnection(from:string|null,to:string,port:number){
  if(!programEditable)return tr('Останови виртуальную сцену перед правкой.','Өңдемес бұрын виртуалды көріністі тоқтат.');
  const a=program.nodes.find(n=>n.id===from),b=program.nodes.find(n=>n.id===to);
  if(!a||a.kind==='OUTPUT')return tr('Сначала выбери выход блока.','Алдымен блок шығысын таңда.');
  if(!b||port<0||port>=inputCount(b)||!Number.isInteger(port))return tr('Выбери вход другого блока.','Басқа блоктың кірісін таңда.');
  if(a===b)return tr('Прямая связь блока с собой запрещена.','Блокты өзіне тікелей жалғауға болмайды.');
  if(program.edges.some(e=>e.from===a.id&&e.to===to&&e.port===port))
   return tr('Эта связь уже есть.','Бұл байланыс бар.');
  const edges=program.edges.filter(e=>e.to!==to||e.port!==port);
  if(edges.length>=160)return tr('Лимит: 160 связей. Для новой сначала освободи порт или удали связь.','Шек: 160 байланыс. Жаңасын қосу үшін портты босат немесе байланысты жой.');
  commit({...program,edges:[...edges,{from:a.id,to,port}]});
  return '';
 }
 function connect(to:string,port:number){
  const issue=placeConnection(wire,to,port);
  setWireNotice(issue);
  if(!issue)setWire(null);
 }
 function remove(){
  if(!selected.length)return;const set=new Set(selected);setWire(null);setSelected([]);
  commit({...program,nodes:program.nodes.filter(n=>!set.has(n.id)),edges:program.edges.filter(e=>!set.has(e.from)&&!set.has(e.to)),...(program.groups?{groups:program.groups.map(g=>({...g,members:g.members.filter(id=>!set.has(id))})).filter(g=>g.members.length>=2)}:{})});
 }
 function pointerStart(event:PointerEvent<HTMLElement>,id?:string){
  if(event.button!==0||(event.target as HTMLElement).closest('button,input'))return;
  if(id){
   if(!programEditable)return;
   const ids=event.shiftKey?selectNode(id,true):selected.includes(id)?selected:selectNode(id);setSelected(ids);
   drag.current={x:event.clientX,y:event.clientY,moved:false,positions:program.nodes.filter(n=>ids.includes(n.id))};
  }else{
   if(event.target!==canvas.current&&!(event.target as HTMLElement).classList.contains('sl-plane'))return;
   drag.current={x:event.clientX,y:event.clientY,moved:false,pan};
  }
  event.currentTarget.setPointerCapture(event.pointerId);
  event.stopPropagation();
 }
 function pointerMove(event:PointerEvent<HTMLElement>){
  const d=drag.current;if(!d)return;const dx=event.clientX-d.x,dy=event.clientY-d.y;
  if(!d.moved&&Math.hypot(dx,dy)<3)return;d.moved=true;
  if(d.pan)setPan({x:limit(d.pan.x+dx),y:limit(d.pan.y+dy)});
  if(d.positions){const next=Object.fromEntries(d.positions.map(n=>[n.id,{x:limit(n.x+dx/zoom),y:limit(n.y+dy/zoom)}]));draft.current=next;setTemp(next);}
 }
 function pointerEnd(event:PointerEvent<HTMLElement>,cancel=false){
  const d=drag.current;if(!d)return;drag.current=null;
  if(d.positions&&d.moved&&!cancel){const coords=draft.current;commit({...program,nodes:program.nodes.map(n=>coords[n.id]?{...n,...coords[n.id]}:n)});}
  setTemp({});draft.current={};
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
 }
 function atCaret(){
  const el=editor.current;if(el)setPrefix((el.value.slice(0,el.selectionStart).match(/[A-Z][A-Z0-9_]*$/i)?.[0]??'').toUpperCase());
 }
 function insert(code:string){
  const el=editor.current;if(!el)return;
  const a=el.selectionStart,b=el.selectionEnd,match=el.value.slice(0,a).match(/[A-Z][A-Z0-9_]*$/i);const start=match&&a===b?a-match[0].length:a;
  const text=el.value.slice(0,start)+code+el.value.slice(b);if(text.length>8192)return;
  commit({...program,text});setHint('');setPrefix('');
  requestAnimationFrame(()=>{el.focus();el.setSelectionRange(start+code.length,start+code.length);});
 }
 function key(e:KeyboardEvent<HTMLElement>){
  e.stopPropagation();
  if((e.target as HTMLElement).closest('.studio-component-shelf'))return;
  if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){e.preventDefault();rewind(e.code==='KeyY'||e.shiftKey?'redo':'undo');return;}
  if(e.key==='Escape'){setWire(null);setWireNotice('');setPending(null);setHint('');}
  if((e.target===canvas.current||(e.target as HTMLElement).closest('.sl-node-title'))&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();remove();}
  if((e.target===canvas.current||(e.target as HTMLElement).closest('.sl-node-title'))&&e.key.startsWith('Arrow')){
   e.preventDefault();
   const x=e.key==='ArrowLeft'?-12:e.key==='ArrowRight'?12:0,y=e.key==='ArrowUp'?-12:e.key==='ArrowDown'?12:0;
   if(selected.length)commit({...program,nodes:program.nodes.map(n=>selected.includes(n.id)?{...n,x:limit(n.x+x),y:limit(n.y+y)}:n)});
   else setPan({x:limit(pan.x-x),y:limit(pan.y-y)});
  }
 }

 function selectNode(id:string,shift=false){
  const members=program.groups?.find(g=>g.members.includes(id))?.members??[id];
  const present=members.every(x=>selected.includes(x));
  return shift?(present?selected.filter(x=>!members.includes(x)):unique([...selected,...members])):members;
 }
 function validCurrent(ids:string[]){return ids.filter(id=>program.nodes.some(n=>n.id===id));}
 function group(){
  if(!programEditable||validCurrent(selected).length<2)return;
  const nodes=new Set(validCurrent(selected)), prev=program.groups??[];
  let i=1;while(prev.some(x=>x.id==='g'+i))i++;
  const g={id:'g'+i,name:groupName.trim().replace(/[\uD800-\uDFFF]/u,'')||tr('Группа ','Топ ')+i,members:[...nodes]};
  commit({...program,groups:[...prev.map(x=>({...x,members:x.members.filter(id=>!nodes.has(id))})).filter(x=>x.members.length>=2),g]});setGroupName('');
 }
 function ungroup(){
  if(programEditable)commit({...program,groups:(program.groups??[]).filter(g=>!g.members.some(id=>selected.includes(id)))});
 }
 const diagram=useMemo(()=>captureDiagram(program,selected),[program,selected]);
 function placementMessage(reason:DiagramPlacement){
  return ({language:tr('Выбери тот же язык схемы.','Сызбаның сол тілін таңда.'),
   initial:tr('Вставь последовательность SFC в пустую программу: в одной схеме только один начальный шаг.',
    'SFC ретін бос бағдарламаға кірістір: бір сызбада бір ғана бастапқы қадам болады.'),
   outputs:tr('В работе уже есть выход с таким именем. Измени имя перед вставкой.',
    'Жұмыста осы атаулы шығыс бар. Кірістіру алдында атауын өзгерт.'),
   space:tr('Схема не помещается в допустимые размеры проекта.','Сызба жобаның рұқсат етілген өлшеміне сыймайды.'),
  })[reason];
 }
 function placeDiagrams(parts:readonly LibrarySelection<LogicDiagram>[]){
  if(!programEditable)return false;
  const result=applyLogicDiagrams(program,parts,{x:(40-pan.x)/zoom,y:(48-pan.y)/zoom});
  if(result.issue){setDiagramIssue(result.issue);return false;}
  const next=result.next;
  commit(next);setSelected(next.groups!.at(-1)!.members);setDiagramIssue(null);setWire(null);
  requestAnimationFrame(()=>fit(next.nodes));
  return true;
 }
 const entry=program.nodes.find(n=>selected.length===1&&n.id===selected[0]);
 const find=(id:string)=>program.nodes.find(n=>n.id===id);
 const xy=(n:LogicNode)=>temp[n.id]??n;
 const write=()=>{run.step(probe);setTestSignals(run.signals);setChecked(true);};
 const candidates=unique(examples).filter(x=>!prefix||x.startsWith(prefix)).slice(0,12);
 const diagnostic=(message:string)=>{
  const suffix=message.match(/^(Expected|Unsupported block in|Duplicate output|Missing connection at port|Use LD or LDN before) (.+)$/);
  const pair:Record<string,[string,string]>={
   'Token limit (512)':['Лимит токенов (512)','Токен шегі (512)'],
   'Expression nesting limit (24)':['Глубина выражения больше 24','Өрнек тереңдігі 24-тен артық'],
   'Expected a Boolean value':['Нужно логическое значение','Логикалық мән қажет'],
   'Expected a destination signal':['Нужен сигнал назначения','Мақсатты сигнал қажет'],
   'Unsupported IL instruction':['Инструкция IL не поддерживается','IL нұсқауы қолдау таппайды'],
   'NOT has no operand':['У NOT нет операнда','NOT операнд қабылдамайды'],
   'Expected a valid Boolean signal':['Нужен допустимый логический сигнал','Жарамды логикалық сигнал қажет'],
   'Instruction limit (256)':['Лимит инструкций (256)','Нұсқау шегі (256)'],
   'Signal name required':['Укажите имя сигнала','Сигнал атауын енгізіңіз'],
   'Expected step → transition → step':['Нужно: шаг → переход → шаг','Қажет: қадам → өту → қадам'],
   'Invalid or occupied port':['Порт недоступен или занят','Порт жарамсыз немесе бос емес'],
   'SFC needs one initial step':['Для SFC нужен один начальный шаг','SFC-ке бір бастапқы қадам қажет'],
   'A transition needs one previous and one next step':['Для перехода нужны один предыдущий и один следующий шаг','Өту үшін бір алдыңғы және бір келесі қадам қажет'],
   'Combinational cycle':['Комбинационный цикл без памяти','Жадысыз логикалық цикл'],
   'Invalid program envelope':['Неподдерживаемая структура программы','Бағдарлама құрылымы қолдау таппайды'],
   'Invalid logic node':['Некорректное описание блока','Блок сипаттамасы жарамсыз'],
   'Invalid logic edge':['Некорректное соединение блоков','Блок байланысы жарамсыз'],
   'Invalid logic groups':['Некорректные группы','Топтар жарамсыз'],
   'Unreachable SFC node':['До этого шага или перехода нет пути из начального шага. Проверь направление связей.','Бұл қадамға не өтуге бастапқы қадамнан жол жоқ. Байланыс бағытын тексеріңіз.'],
   'Expected':['Ожидается','Күтіледі'],
   'Unsupported block in':['Блок не поддерживается в','Блокқа қолдау жоқ:'],
   'Duplicate output':['Повторный выход','Қайталанған шығыс'],
   'Missing connection at port':['Нет соединения на порте','Портта байланыс жоқ:'],
   'Use LD or LDN before':['Сначала используйте LD или LDN, потом','Бұның алдында LD не LDN қолданыңыз:'],
  };
  const found=pair[message]??(suffix?pair[suffix[1]!]:undefined);
  return found?found[language==='ru'?0:1]+(suffix&&!pair[message]?' '+suffix[2]:''):message;
 };
 function inspect(d:LogicDiagnostic){
  if(d.line&&editor.current){
   const el=editor.current, parts=program.text.split('\n');
   const pos=parts.slice(0,d.line-1).reduce((offset,line)=>offset+line.length+1,0)+(d.column??1)-1;
   el.focus();el.setSelectionRange(pos,Math.min(pos+1,program.text.length));
   const style=getComputedStyle(el),lineHeight=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.55;
   const lineTop=(d.line-1)*lineHeight+parseFloat(style.paddingTop);
   if(lineTop<el.scrollTop||lineTop+lineHeight>el.scrollTop+el.clientHeight)
    el.scrollTop=Math.max(0,lineTop-2*lineHeight);
  }else if(d.node){
   const node=find(d.node);
   if(node){
    const before=document.activeElement;
    setSelected([node.id]);fit([node]);
    requestAnimationFrame(()=>{
     if(document.activeElement!==before&&document.activeElement!==document.body)return;
     const target=Array.from(canvas.current?.querySelectorAll<HTMLElement>('[data-logic-node]')??[])
      .find(el=>el.dataset.logicNode===node.id);
     const button=target?.querySelector<HTMLButtonElement>('.sl-node-title');
     if(button){canvas.current?.scrollIntoView({block:'center',inline:'nearest'});button.focus({preventScroll:true});}
    });
   }
  }
 }
 const diagnosticTitle=language==='ru'?'Исправьте программу перед запуском.':'Іске қоспас бұрын бағдарламаны түзетіңіз.';
 const fromNodes=program.nodes.filter(n=>n.kind!=='OUTPUT'),toNodes=program.nodes.filter(n=>inputCount(n)>0);
 const linkTo=toNodes.find(n=>n.id===linkFields.to),linkFrom=fromNodes.find(n=>n.id===linkFields.from);
 const canLink=!!linkTo&&!!linkFrom&&programEditable;
 const portCount=linkTo?inputCount(linkTo):0;
 const truths=entry?logicTruth(entry.kind):[];
 const mechanismExplanation:Partial<Record<LogicKind,[string,string]>>={
  AND:['Q=1 только если оба входа равны 1.','Q=1, егер екі кіріс те 1 болса.'],
  OR:['Q=1, если хотя бы один вход равен 1.','Кемінде бір кіріс 1 болса, Q=1.'],
  NOT:['Q меняет 0 на 1 и 1 на 0.','Q 0-ді 1-ге, 1-ді 0-ге ауыстырады.'],
  NAND:['Q=0 только при двух единицах.','Екі кіріс те 1 болса ғана Q=0.'],
  NOR:['Q=1 только при двух нулях.','Екі кіріс те 0 болса ғана Q=1.'],
  XOR:['Q=1, если входы различаются.','Кірістер әртүрлі болса, Q=1.'],
  XNOR:['Q=1, если входы равны.','Кірістер тең болса, Q=1.'],
  DFF:['A — данные, B — тактовый вход. На фронте B запоминается A; результат виден на следующем такте.','A — дерек, B — такт кірісі. B фронтында A есте қалады; нәтиже келесі тактте көрінеді.'],
  SR:['A устанавливает, B сбрасывает. При двух единицах побеждает сброс.','A орнатады, B ысырады. Екі кіріс те 1 болса, ысыру басым.'],
  TON:['A должен быть равен 1 подряд столько тактов, сколько задано в пороге. Ноль на A сбрасывает счёт.','A шекке тең қатар такт бойы 1 болуы керек. A нөл болса, санау ысырылады.'],
  CTU:['Считает фронты 0→1 на A. B сбрасывает счёт, даже если пришёл новый фронт.','A кірісіндегі 0→1 фронттарын санайды. Жаңа фронт болса да, B санауды ысырады.'],
  SWITCH:['Источник 0/1, меняется в свойствах при остановленной сцене.','0/1 көзі; көрініс тоқтағанда қасиеттерінен өзгертіледі.'],
 };
 const explain=entry?mechanismExplanation[entry.kind]:undefined;
 const isSFC=program.language==='SFC';
 const shownName=(n:LogicNode|undefined)=>n?.label||n?.name||n?.id||'—';
 const optionName=(n:LogicNode)=>n.name||n.label?n.id+' · '+shownName(n):n.kind+' #'+n.id;
 const availableResult=Object.keys(alive).length>0;
 const liveValue=(n:LogicNode)=>availableResult?String(Number(alive['$'+n.id]===true)):'—';
 const actualTransition=(n:LogicNode)=>n.name&&Object.hasOwn(visibleIn,n.name)?String(Number(visibleIn[n.name])):n.name&&!sandbox&&!ins.includes(n.name)?tr('0 (не назначен)','0 (тағайындалмаған)'):availableResult||sandbox?'0':'—';

 const groups=program.groups??[];
 const activeGroup=groups.find(g=>selected.length===g.members.length&&g.members.every(id=>selected.includes(id)));
 const variableBits=Object.entries(alive).filter(([k])=>!k.startsWith('$')&&!ins.includes(k)&&!outs.includes(k));
 const subgroup=(members:string[])=>program.nodes.filter(n=>members.includes(n.id)).map(xy);
 const seconds=(scans:number)=>new Intl.NumberFormat(language==='ru'?'ru-RU':'kk-KZ',{maximumFractionDigits:4}).format(scans*scanSeconds);
 const content=<section className="spatial-logic" data-spatial-logic data-logic-expanded={expanded?'true':'false'} onKeyDown={key}>
  <button className="sl-expand" data-logic-expand type="button" ref={toggle} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?tr('Вернуть в панель','Тақтаға қайтару'):tr('Развернуть редактор','Редакторды кеңейту')}</button>
  <fieldset className="sl-edit-surface" disabled={!programEditable}>
  <header className="sl-toolbar">
   <button type="button" data-logic-undo aria-keyshortcuts="Control+Z" onClick={()=>rewind('undo')} disabled={!(history?.canUndo??back.current.length)}>{tr('Отменить','Болдырмау')}</button>
   <button type="button" data-logic-redo aria-keyshortcuts="Control+Shift+Z" onClick={()=>rewind('redo')} disabled={!(history?.canRedo??forward.current.length)}>{tr('Повторить','Қайталау')}</button>
   <label className="sl-language">{t.language} <select data-logic-language aria-describedby={languageDetail} value={program.language}
    onChange={e=>switchLanguage(e.target.value as LogicLanguage)}>{logicLanguages.map(l=><option value={l} key={l}>{l} · {shortLanguage[l][language==='ru'?0:1]}</option>)}</select></label>
   <small className="sl-language-detail" id={languageDetail}>{title[program.language]}</small>
   <button type="button" data-logic-example onClick={()=>setPending(program.language)}>{t.example}</button>
   <button type="button" data-logic-check onClick={()=>setChecked(true)}>{t.test}</button>
   {pending&&<span className="sl-confirm" role="group" aria-label={t.exampleTitle}>{t.exampleTitle} <button type="button" data-logic-replace onClick={()=>accept(pending)}>{t.reset}</button><button type="button" data-logic-blank onClick={()=>accept(pending,true)}>{t.blank}</button><button type="button" onClick={()=>setPending(null)}>{t.back}</button></span>}
  </header>
  {visual?<div className="sl-visual">
   <div className="sl-toolbar">
    <select aria-label={t.add} data-logic-add-kind value={kind??logicPalette(program.language)[0]} onChange={e=>setKind(e.target.value as LogicKind)}>{logicPalette(program.language).map(k=><option key={k}>{k}</option>)}</select>
    <button type="button" data-logic-add onClick={addBlock} disabled={program.nodes.length>=80}>{t.add}</button>
    <button type="button" data-logic-remove onClick={remove} disabled={!selected.length}>{t.remove}</button>
    {wire&&<button type="button" onClick={()=>setWire(null)}>{t.cancelWire}</button>}
    <label>{t.zoom} <input data-logic-zoom type="range" min=".4" max="2" step=".1" value={zoom} onChange={e=>setZoom(+e.target.value)}/> {Math.round(zoom*100)}%</label>
    <button type="button" data-logic-fit onClick={()=>fit()}>{t.fit}</button>
    <label>{tr('Имя группы','Топ атауы')} <input data-logic-group-name maxLength={48} value={groupName} onChange={e=>setGroupName(e.target.value)}/></label>
    <button type="button" data-logic-group onClick={group} disabled={validCurrent(selected).length<2}>{tr('Сгруппировать','Топтау')}</button>
    <button type="button" data-logic-ungroup onClick={ungroup} disabled={!groups.some(g=>g.members.some(id=>selected.includes(id)))}>{tr('Разгруппировать','Топты тарату')}</button>
   </div>
   <small>{t.selection} · {tr('Alt + выбор — отдельный блок внутри группы','Alt + таңдау — топ ішіндегі жеке блок')} · {t.move} · {tr('Tab: блоки и порты; Enter: выбор/связь; стрелки: сдвиг; Esc: отмена','Tab: блоктар мен порттар; Enter: таңдау/байланыс; меңзер пернелері: жылжыту; Esc: бас тарту')}</small>
   <div ref={canvas} tabIndex={0} className="sl-canvas" data-logic-canvas aria-label={t.canvas} onPointerDown={e=>pointerStart(e)} onPointerMove={pointerMove} onPointerUp={e=>pointerEnd(e)} onPointerCancel={e=>pointerEnd(e,true)}>
    <div className="sl-plane" style={{transform:'translate('+pan.x+'px,'+pan.y+'px) scale('+zoom+')'}}>
     {groups.map(g=>{
      const b=subgroup(g.members);if(!b.length)return null;
      const x=Math.min(...b.map(n=>n.x))-13,y=Math.min(...b.map(n=>n.y))-34;
      return <div className="sl-group" data-logic-group-id={g.id} data-logic-component-origin={logicOriginLabel(g.origin)} key={g.id} style={{left:x,top:y,width:Math.max(...b.map(n=>n.x+134))-x,height:Math.max(...b.map(n=>n.y+81))-y}}>
       <button type="button" onClick={()=>setSelected(g.members)} aria-pressed={g.members.every(id=>selected.includes(id))}>{g.name}</button></div>;
     })}
     {program.edges.map((edge,i)=>{
      const a=find(edge.from),b=find(edge.to);if(!a||!b)return null;const ca=xy(a),cb=xy(b);
      const start={x:ca.x+120,y:ca.y+24};const end={x:cb.x,y:cb.y+24+edge.port*26};const len=Math.hypot(end.x-start.x,end.y-start.y);
      return <button type="button" title={t.remove} aria-label={t.remove+': '+a.id+' → '+b.id} data-logic-edge={i} key={i} className={'sl-wire '+(alive['$'+a.id]?'sl-high':'')} style={{left:start.x,top:start.y,width:len,transform:'rotate('+Math.atan2(end.y-start.y,end.x-start.x)+'rad)'}} onClick={()=>commit({...program,edges:program.edges.filter((_,j)=>i!==j)})}/>;
     })}
     {program.nodes.map(n=>{
      const count=inputCount(n);
      const v=alive['$'+n.id]===true||alive[n.id]===true, pos=xy(n), active=selected.includes(n.id);
      return <div data-logic-node={n.id} data-logic-position={n.x+':'+n.y} key={n.id} className={'sl-node '+(active?'sl-selected ':'')+(v?'sl-live':'')} style={{left:pos.x,top:pos.y}} onPointerDown={e=>pointerStart(e,n.id)}>
       <button type="button" className="sl-node-title" aria-pressed={active} title={t.select} onDoubleClick={()=>setSelected([n.id])} onClick={e=>setSelected(e.altKey?[n.id]:selectNode(n.id,e.shiftKey))}>{n.kind}<small>{shownName(n)}</small><small>{isSFC&&n.name?'· '+n.name+' ':''}{n.kind==='SWITCH'?Number(n.value??false):liveValue(n)}</small></button>
       {Array.from({length:count},(_,i)=><button type="button" className="sl-pin sl-in" key={i} style={{top:16+26*i}} data-logic-port={n.id+':'+i} aria-label={shownName(n)+' · '+n.kind+' · '+t.port+' '+(i+1)} onClick={()=>connect(n.id,i)}>{i+1}</button>)}
       {n.kind!=='OUTPUT'&&<button type="button" className={'sl-pin sl-out '+(wire===n.id?'sl-armed':'')} data-logic-wire={n.id} aria-pressed={wire===n.id} aria-label={shownName(n)+' · '+n.kind+' · '+t.out} onClick={()=>{setWire(wire===n.id?null:n.id);setWireNotice('');}}>›</button>}
       <span className="sl-node-grip" aria-hidden="true">···</span>
      </div>;
     })}
    </div>
   </div>
   {wireNotice&&<p className="sl-wire-notice" role="status">{wireNotice}</p>}
   {entry&&<div className="sl-toolbar sl-properties">
    <strong>{entry.kind}</strong>
    <label>{tr('Подпись блока','Блок жазуы')} <input data-logic-label value={entry.label??''} maxLength={48} onChange={e=>update(entry.id,{label:e.target.value.replace(/[\u0000-\u001f\uD800-\uDFFF]/u,'')})}/></label>
    {control(entry.kind)&&<label>{t.signal} <input aria-label={t.signal} data-logic-signal pattern="[A-Z][A-Z0-9_]{0,23}" list="spatial-logic-signals" value={entry.name??''} maxLength={24} onChange={e=>{const v=e.target.value.toUpperCase();if(!v||nameRE.test(v))update(entry.id,{name:v});}}/><datalist id="spatial-logic-signals">{(entry.kind==='OUTPUT'||entry.kind==='STEP'||entry.kind==='INITIAL'?outs:ins).map(x=><option value={x} key={x}/>)}</datalist></label>}
    {entry.kind==='SWITCH'&&<label><input data-logic-switch type="checkbox" checked={entry.value===true} onChange={e=>update(entry.id,{value:e.target.checked})}/> {t.switch}</label>}
    {['TON','CTU'].includes(entry.kind)&&<label>{t.preset} <input type="number" min={1} max={600} step={1} value={entry.preset??2} onChange={e=>{const v=+e.target.value;if(Number.isInteger(v)&&v>=1&&v<=600)update(entry.id,{preset:v});}}/> {entry.kind==='TON'?'≈ '+seconds(entry.preset??2)+' s':tr('фронтов','фронт')}</label>}
   </div>}
   {!!program.nodes.length&&<details className="sl-connections"><summary>{tr('Соединения','Байланыстар')} <span>({program.edges.length})</span></summary>
    <div className="sl-connection-controls" role="group" aria-label={tr('Соединить блоки без перетаскивания','Блоктарды сүйремей жалғау')}>
     <div><label>{tr('Выход блока','Блок шығысы')}<select data-logic-link-from value={linkFrom?.id??''} aria-describedby={linkFrom&&shownName(linkFrom).length>12?linkDetail+'-from':undefined}
      onChange={e=>{setLinkFields({...linkFields,from:e.currentTarget.value});setLinkNotice('');}}>
      <option value="">—</option>{fromNodes.map(n=><option key={n.id} value={n.id}>{optionName(n)}</option>)}</select></label>
      {linkFrom&&shownName(linkFrom).length>12&&<small id={linkDetail+'-from'} data-logic-link-from-detail>{shownName(linkFrom)}</small>}</div>
     <div><label>{tr('Вход блока','Блок кірісі')}<select data-logic-link-to value={linkTo?.id??''} aria-describedby={linkTo&&shownName(linkTo).length>12?linkDetail+'-to':undefined}
      onChange={e=>{setLinkFields({...linkFields,to:e.currentTarget.value,port:0});setLinkNotice('');}}>
      <option value="">—</option>{toNodes.map(n=><option key={n.id} value={n.id}>{optionName(n)}</option>)}</select></label>
      {linkTo&&shownName(linkTo).length>12&&<small id={linkDetail+'-to'} data-logic-link-to-detail>{shownName(linkTo)}</small>}</div>
     {portCount>0&&<label>{tr('Номер входа','Кіріс нөмірі')}<select data-logic-link-port value={Math.min(linkFields.port,portCount-1)} onChange={e=>{setLinkFields({...linkFields,port:Number(e.currentTarget.value)});setLinkNotice('');}}>
      {Array.from({length:portCount},(_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label>}
     <button type="button" data-logic-link-commit disabled={!canLink} onClick={()=>{
      if(!canLink)return;
      const issue=placeConnection(linkFrom.id,linkTo.id,Math.min(linkFields.port,portCount-1));
      setLinkNotice(issue||tr('Соединение записано в черновик.','Байланыс жоба нобайына жазылды.'));
     }}>{tr('Соединить','Жалғау')}</button>
    </div>
    <p className="sl-units">{tr('Занятый вход получит новый источник. Действие можно отменить.','Бос емес кіріске жаңа көз жалғанады. Әрекетті болдырмауға болады.')}</p>
    {linkNotice&&<p className="sl-link-receipt" role="status" data-logic-link-result>{linkNotice}</p>}
    {!!program.edges.length&&<ul>{program.edges.map((e,i)=><li key={i}>{find(e.from)?.name??e.from} → {find(e.to)?.name??e.to} · {t.port} {e.port+1} · {Number(!!alive['$'+e.from])}
     <button type="button" data-logic-edge-remove={i} onClick={()=>{setLinkNotice('');commit({...program,edges:program.edges.filter((_,j)=>i!==j)});}}>{tr('Разорвать','Ажырату')}</button></li>)}</ul>}
   </details>}
   {activeGroup?.origin&&<p className="sl-units" data-logic-selected-origin>
    {tr('Основа группы','Топтың негізі')}: {logicOriginLabel(activeGroup.origin)}</p>}
   <StudioComponentShelf language={language} scope="logic" storageKey={logicComponentKey} registry={logicDiagramRegistry}
    legacyRead={()=>readLegacyDiagrams(localStorage.getItem(legacyLogicComponentKey))} allowPaste titleLimit={48}
    stock={stockDiagrams} selection={diagram} onInsert={placeDiagrams} locked={!programEditable} destination={program}
    ports={diagramPorts} mayRevise={(old,next)=>old.language===next.language}
    mayRequire={(part,dep)=>part.language!=='SFC'&&part.language===dep.language}
    placementReason={payload=>{const reason=diagramPlacementIssue(program,payload);return reason?placementMessage(reason):null}}
    compatibility={tr('Учебная виртуальная автоматика · без физического контроллера','Оқу виртуалды автоматикасы · физикалық контроллерсіз')}
    preview={payload=><LogicComponentPreview language={language} diagram={payload}/>}
    facts={payload=><LogicComponentFacts language={language} diagram={payload}/>}
    noSelection={tr('Выдели законченную цепь из 2–30 блоков вместе со всеми связями. Имена сигналов сохранятся.',
     'Барлық байланысы бар 2–30 блоктан тұратын толық тізбекті таңда. Сигнал атаулары сақталады.')}/>
   {diagramIssue&&<p className="sl-wire-notice" role="alert" data-logic-library-issue>{placementMessage(diagramIssue)}</p>}

  </div>:<>
   <div className="sl-code">
    <pre ref={gutter} className="sl-lines" aria-hidden="true">{program.text.split('\n').map((_,i)=>i+1).join('\n')}</pre>
    <div className="sl-buffer">
     <pre ref={overlay} aria-hidden="true">{tokens(program.text)}{'\n'}</pre>
     <textarea ref={editor} data-logic-text aria-label={t.program} wrap="off" maxLength={8192} value={program.text} spellCheck={false} autoCapitalize="off" onChange={e=>{commit({...program,text:e.target.value});atCaret();}} onSelect={atCaret} onScroll={e=>{if(overlay.current){overlay.current.scrollTop=e.currentTarget.scrollTop;overlay.current.scrollLeft=e.currentTarget.scrollLeft;}if(gutter.current)gutter.current.scrollTop=e.currentTarget.scrollTop;}} onKeyDown={e=>{if(e.ctrlKey&&e.code==='Space'){e.preventDefault();atCaret();setHint(t.complete);}if(e.key==='Tab'&&hint&&candidates[0]){e.preventDefault();insert(candidates[0]);}}}/>
    </div>
   </div>
   <div className="sl-toolbar"><button type="button" onClick={()=>{atCaret();setHint(hint?'':t.complete);}} aria-expanded={!!hint}>{t.complete} (Ctrl+Space)</button>
   {hint&&(candidates.length?candidates:examples.slice(0,12)).map(x=><button type="button" key={x} onClick={()=>insert(x)}>{x}</button>)}</div>
  </>}
  </fieldset>
  {isSFC&&<details className="sl-sfc-status" data-logic-sfc open><summary>{tr('Состояния и переходы SFC','SFC күйлері мен өтулері')}</summary>
   <ul>{program.nodes.filter(n=>n.kind==='STEP'||n.kind==='INITIAL').map(n=><li data-logic-sfc-state={n.id} data-active={alive['$'+n.id]?'1':'0'} key={n.id}>{shownName(n)} · {n.kind==='INITIAL'?tr('начальное','бастапқы'):tr('состояние','күй')} · {n.name||'—'} · {availableResult?(alive['$'+n.id]?tr('активно','белсенді'):tr('неактивно','белсенді емес')):'—'}</li>)}</ul>
   <table><thead><tr><th>{tr('Из','Қайдан')}</th><th>{tr('Переход','Өту')}</th><th>{tr('Условие','Шарт')}</th><th>{tr('В','Қайда')}</th><th>{tr('Последний такт','Соңғы такт')}</th></tr></thead>
    <tbody>{program.nodes.filter(n=>n.kind==='TRANSITION').map(n=><tr data-logic-sfc-transition={n.id} data-fired={alive['$'+n.id]?'1':'0'} key={n.id}><td>{shownName(find(program.edges.find(e=>e.to===n.id)?.from??''))}</td><td>{shownName(n)}</td><td>{n.name||'—'} = {actualTransition(n)}</td><td>{shownName(find(program.edges.find(e=>e.from===n.id)?.to??''))}</td><td>{availableResult?(alive['$'+n.id]?tr('сработал','іске асты'):tr('не сработал','іске аспады')):'—'}</td></tr>)}</tbody>
   </table>
  </details>}
  {explain&&<p data-logic-explain className="sl-units">{entry?.kind} · {tr(...explain)}</p>}
  {!!truths.length&&<table className="sl-truth" data-logic-truth><caption>{tr('Таблица истинности','Ақиқат кестесі')} · {entry?.kind}</caption><thead><tr><th>A</th>{truths[0]?.[1]!==null&&<th>B</th>}<th>Q</th></tr></thead><tbody>{truths.map(([a,b,q],i)=><tr key={i}><td>{+a}</td>{b!==null&&<td>{+b}</td>}<td>{+q}</td></tr>)}</tbody></table>}
  <p className="sl-units">{tr('Такт виртуальной сцены','Виртуалды көрініс тактісі')} ≈ {seconds(1)} s. TON {tr('считает непрерывные такты 1; CTU — фронты, сброс имеет приоритет.','үздіксіз 1 такттерін санайды; CTU — фронттарды, ысыру басым.')} SR {tr('запоминает установку до сброса.','орнатуды ысыруға дейін сақтайды.')}</p>
  {!programEditable&&<p className="sl-units">{tr('Для правки останови виртуальную сцену.','Өңдеу үшін виртуалды көріністі тоқтатыңыз.')}</p>}
  <div className="sl-diagnostics" aria-live="polite" data-logic-diagnostics data-logic-message={flags.diagnostics.length?'error':checked?'checked':undefined}>
   {flags.diagnostics.length?<><strong>{diagnosticTitle}</strong><ul>{flags.diagnostics.slice(0,12).map((d,i)=><li key={i}>{d.line||d.node?<button type="button" onClick={()=>inspect(d)}>{d.line?t.line+' '+d.line+':'+d.column:d.node} · {diagnostic(d.message)}</button>:diagnostic(d.message)}
    {onExplain&&<button type="button" aria-haspopup="dialog" data-sp-study-open="logic"
     onClick={e=>onExplain({...d,message:diagnostic(d.message)},e.currentTarget)}>{tr('Как найти причину?','Себебін қалай табамыз?')}</button>}
   </li>)}</ul></>:checked?t.ok:null}
  </div>
  {!!warned.length&&<div className="sl-binding-warnings" data-logic-bindings aria-live="polite"><strong>{tr('Проверь привязки виртуальной сцены','Виртуалды көрініс байланыстарын тексеріңіз')}</strong><ul>
   {warned.map((w,i)=><li key={i}><button type="button" data-logic-warning={w.signal} onClick={()=>inspect(w)}>{w.signal} · {w.line?t.line+' '+w.line+':'+w.column:w.node}</button> {w.kind==='input'?tr('Не назначен. В сцене читается как 0; для проверки можно отдельно подать 1 в учебной панели.','Тағайындалмаған. Көріністе 0 болып оқылады; сынақ тақтасында 1 беруге болады.'):tr('Выход не назначен механизму. Значение видно в логике, но не меняет сцену.','Шығыс механизмге бекітілмеген. Мән логикада көрінеді, бірақ көрініс өзгермейді.')}</li>)}
  </ul></div>}
  <details className="sl-signals" open><summary>{t.input} / {t.output}</summary>
   <div className="sl-toolbar"><label><input type="checkbox" data-logic-test-mode checked={sandbox} onChange={e=>setSandbox(e.target.checked)}/> {t.testMode}</label>
    {sandbox&&<><button type="button" data-logic-step onClick={write} disabled={!!flags.diagnostics.length}>{t.one}</button><button type="button" onClick={()=>{setRunEpoch(epoch=>epoch+1);setTestSignals({});}}>{t.resetTest}</button></>}
   </div>
   {!!variableBits.length&&<p data-logic-variables>{tr('Переменные','Айнымалылар')}: {variableBits.map(([key,value])=>key+'='+Number(value)).join(' · ')}</p>}
   {!!trace.length&&<details data-logic-scan><summary>{tr('Трасса последних тактов','Соңғы тактілер трассасы')}</summary><label><input type="checkbox" checked={tracePaused} onChange={e=>setTracePaused(e.target.checked)}/> {tr('Пауза трассы','Трассаны кідірту')}</label><ol>{trace.map(row=><li key={row.tick}>#{row.tick} · {seconds(row.tick)} s · {Object.entries({...row.inputs,...row.outputs}).map(([k,v])=>k+'='+Number(v)).join(' ')}</li>)}</ol></details>}
   <dl data-logic-bits>{unique([...(sandbox?sandboxNames:ins),...Object.keys(visibleIn)]).filter(k=>!k.startsWith('$')).map(k=><div key={'i'+k}><dt>{t.input} · {k}</dt><dd>{sandbox?<label><input data-logic-input={k} aria-label={k} type="checkbox" checked={!!visibleIn[k]} onChange={e=>setProbe({...probe,[k]:e.target.checked})}/>{+!!visibleIn[k]}</label>:+!!visibleIn[k]}</dd></div>)}
   {unique([...outs,...Object.keys(visibleOut)]).filter(k=>!k.startsWith('$')).map(k=><div key={'o'+k}><dt>{t.output} · {k}</dt><dd data-logic-output={k}>{+!!visibleOut[k]}</dd></div>)}</dl>
  </details>
 </section>;
 return <>
  <dialog className="sl-dialog" ref={modal} aria-label={tr('Редактор виртуальной программы','Виртуалды бағдарлама редакторы')} onCancel={e=>{e.preventDefault();setExpanded(false);}}/>
  {expanded&&modal.current?createPortal(content,modal.current):content}
 </>;
}
export const emptySpatialLogic=createSpatialProgram;

