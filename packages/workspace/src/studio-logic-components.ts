import {compileSpatialProgram,decodeLogicComponent,decodeSpatialProgram,copyLogicDiagram,type LogicNode,
 type LogicLanguage,type SpatialProgram} from './spatial-logic.ts'
import {componentRef,studioComponents,type ComponentPort,type LibrarySelection} from './studio-components.ts'

export type DiagramLanguage=Extract<LogicLanguage,'LD'|'FBD'|'SFC'|'GATES'>
export type LogicDiagram=SpatialProgram & {language:DiagramLanguage}
export const diagramLanguages:readonly DiagramLanguage[]=['LD','FBD','SFC','GATES']
export const logicComponentKey='bagyt-studio-logic-components'
export const legacyLogicComponentKey='bagyt.logic.components.v1'
const shape=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
const keys=(x:unknown,fields:readonly string[])=>shape(x)&&Object.keys(x).every(k=>fields.includes(k))
const coreKeys=['language','text','nodes','edges'] as const
const nodeKeys=['id','kind','x','y','name','label','value','preset'] as const
const edgeKeys=['from','to','port'] as const

export function isLogicDiagram(value:unknown):value is LogicDiagram{
 if(!shape(value)||!keys(value,coreKeys)||!diagramLanguages.includes(value.language as DiagramLanguage)||value.text!==''||
  !Array.isArray(value.nodes)||value.nodes.length<2||value.nodes.length>30||!value.nodes.every(n=>keys(n,nodeKeys))||
  !Array.isArray(value.edges)||!value.edges.every(e=>keys(e,edgeKeys)))return false
 try{return compileSpatialProgram(decodeSpatialProgram(value)).diagnostics.length===0}
 catch{return false}
}

export function diagramPorts(diagram:LogicDiagram):readonly ComponentPort[]{
 const ports=new Map<string,ComponentPort>()
 for(const n of diagram.nodes){
  const direction=['INPUT','CONTACT','NC','TRANSITION'].includes(n.kind)?'input':
   ['OUTPUT','STEP','INITIAL'].includes(n.kind)?'output':undefined
  if(direction&&n.name)ports.set(direction+':'+n.name,{id:n.name,direction,signal:'boolean'})
 }
 return [...ports.values()]
}

const portKey=(port:ComponentPort)=>port.direction+':'+port.id
const registry=studioComponents('virtual-logic-diagram',isLogicDiagram,undefined,{
 metadata:entry=>{
  const expected=new Set(diagramPorts(entry.payload).map(portKey))
  return entry.title.length<=48&&entry.ports.length===expected.size&&entry.ports.every(p=>expected.has(portKey(p)))&&
   (entry.payload.language!=='SFC'||!entry.dependencies.length)
 },
 dependency:(from,to)=>from.language===to.language,
})
/** Old paste/file format supported explicitly; not a fallback for malformed v2. */
export const logicDiagramRegistry={...registry,importFile(raw:string){
 let from:unknown
 if(raw.length<=32000){try{from=JSON.parse(raw)}catch{/* new parser will reject */}}
 if(shape(from)&&Object.keys(from).length===4&&keys(from,['id','name','schema','program']))return admitLegacy(from)
 return registry.importFile(raw)
}}

function admitLegacy(value:unknown){
 if(!shape(value)||!keys(value,['schema','name','id','program'])||!isLogicDiagram(value.program)||value.program.language==='SFC')
  throw TypeError('legacy-diagram')
 const old=decodeLogicComponent(value),diagram=value.program
 return registry.define(old.id,1,old.name,diagram,{ports:diagramPorts(diagram)})
}

/** Emitted data is a copy; the old key is never deleted or rewritten. */
export function readLegacyDiagrams(raw:string|null){
 const empty=registry.read(null)
 if(raw===null)return empty
 if(raw.length>100000)throw TypeError('legacy-diagram-budget')
 const list:unknown=JSON.parse(raw)
 if(!Array.isArray(list)||list.length>12)throw TypeError('legacy-diagram-list')
 return list.reduce((catalog,value:unknown)=>registry.append(catalog,admitLegacy(value)),empty)
}

export function captureDiagram(program:SpatialProgram,ids:readonly string[]):LogicDiagram|null{
 const keep=new Set(ids)
 if(program.edges.some(edge=>keep.has(edge.from)!==keep.has(edge.to)))return null
 const layout={language:program.language,text:'',nodes:program.nodes.filter(n=>keep.has(n.id)),edges:program.edges.filter(e=>keep.has(e.from))}
 return isLogicDiagram(layout)?layout:null
}

export type DiagramPlacement='language'|'initial'|'outputs'|'space'
export function diagramPlacementIssue(work:SpatialProgram,diagram:LogicDiagram):DiagramPlacement|null{
 if(work.language!==diagram.language)return 'language'
 if(diagram.language==='SFC'&&work.nodes.length!==0)return 'initial'
 const outs=new Set(work.nodes.filter(n=>n.kind==='OUTPUT').map(n=>n.name))
 if(diagram.nodes.some(n=>n.kind==='OUTPUT'&&outs.has(n.name)))return 'outputs'
 return work.nodes.length+diagram.nodes.length>80||work.edges.length+diagram.edges.length>160||(work.groups?.length??0)>=40?'space':null
}

export function applyLogicDiagrams(work:SpatialProgram,selected:readonly LibrarySelection<LogicDiagram>[],point:{x:number;y:number}):
 {next:SpatialProgram;issue?:never}|{issue:DiagramPlacement;next?:never}{
 if(!selected.length)return {issue:'space' as const}
 try{
  let next=work,y=Math.round(point.y)
  const x=Math.round(point.x)
  for(const part of selected){
   if(!isLogicDiagram(part.payload)||part.title.length>48)return {issue:'space' as const}
   const issue=diagramPlacementIssue(next,part.payload);if(issue)return {issue}
   const box=logicBounds(part.payload.nodes)
   if(x < -5000||y < -5000||x+box.width>5000||y+box.height>5000)return {issue:'space' as const}
   next=copyLogicDiagram(next,part.payload,part.title,{x,y},part.origin)
   y+=box.height+120
  }
  return {next}
 }catch{return {issue:'space' as const}}
}

export function logicBounds(nodes:readonly LogicNode[]){
 const x=nodes.map(n=>n.x),y=nodes.map(n=>n.y),left=Math.min(...x),top=Math.min(...y)
 return {left,top,width:Math.max(...x)-left,height:Math.max(...y)-top}
}

const node=(id:string,kind:LogicNode['kind'],x:number,y=0,props:Partial<LogicNode>={}):LogicNode=>({id,kind,x,y,...props})
const line=(from:string,to:string,port=0)=>({from,to,port})
export const stockDiagrams:readonly {id:string;revision:number;title:readonly [string,string];description:readonly [string,string];payload:LogicDiagram}[]=[
 {id:'ld-inverse',revision:1,title:['Лампа с размыкающим контактом','Ажыратқыш түйіспесі бар шам'],
  description:['Проследи, как выключатель гасит виртуальную лампу.','Ажыратқыш виртуалды шамды қалай өшіретінін бақыла.'],
  payload:{language:'LD',text:'',nodes:[node('s','TRUE',0),node('c','NC',170,0,{name:'SENSOR'}),node('q','OUTPUT',340,0,{name:'LAMP'})],
   edges:[line('s','c'),line('c','q')]}},
 {id:'fbd-delay',revision:1,title:['Таймер включения лампы','Шамды кідіртіп қосу'],
  description:['Измени длительность сигнала: лампа включается только после трёх тактов непрерывного входа.','Сигнал ұзақтығын өзгерт: шам үздіксіз үш такттан кейін ғана жанады.'],
  payload:{language:'FBD',text:'',nodes:[node('s','INPUT',0,0,{name:'SENSOR'}),node('t','TON',170,0,{preset:3}),node('q','OUTPUT',340,0,{name:'LAMP'})],
   edges:[line('s','t'),line('t','q')]}},
 {id:'gates-xor',revision:1,title:['Переключатели XOR','XOR ауыстырып-қосқыштары'],
  description:['Сравни четыре входные комбинации: лампа загорается, когда входы различаются.','Төрт кіріс комбинациясын салыстыр: кірістер әртүрлі болса, шам жанады.'],
  payload:{language:'GATES',text:'',nodes:[node('a','INPUT',0,0,{name:'A'}),node('b','INPUT',0,110,{name:'B'}),
   node('x','XOR',180,55),node('q','OUTPUT',340,55,{name:'LAMP'})],edges:[line('a','x'),line('b','x',1),line('x','q')]}},
 {id:'sfc-exhibit-state',revision:1,title:['Последовательность «Готово → свет»','«Дайын → жарық» реті'],
  description:['Изучи смену состояния музейного макета после одного учебного сигнала.','Бір оқу сигналынан кейін музей макетінің күйі қалай өзгеретінін зертте.'],
  payload:{language:'SFC',text:'',nodes:[node('i','INITIAL',0),node('t','TRANSITION',170,0,{name:'START'}),
   node('s','STEP',340,0,{name:'LAMP'})],edges:[line('i','t'),line('t','s')]}},
]

export const logicOriginLabel=(origin:NonNullable<SpatialProgram['groups']>[number]['origin'])=>origin&&componentRef(origin)
