import {logicPorts} from './spatial-logic'
import {logicBounds,type LogicDiagram} from './studio-logic-components'

/** Draw the actual stored topology. The editor and preview use the same pin
 * count, coordinates, rows and names; neither preview nor import runs a scan. */
export function LogicComponentPreview({diagram,language}:{diagram:LogicDiagram;language:'ru'|'kk'}){
 const kk=language==='kk',box=logicBounds(diagram.nodes),nodes=new Map(diagram.nodes.map(n=>[n.id,n]))
 return <svg className="sl-component-preview" data-logic-component-preview viewBox={[box.left-18,box.top-18,box.width+156,box.height+110].join(' ')}
  role="img" aria-label={(kk?'Сақталған сызбаның нақты байланыстары · ':'Фактические связи сохранённой схемы · ')+diagram.language}>
  {diagram.edges.map((e,i)=>{const from=nodes.get(e.from),to=nodes.get(e.to)
   return from&&to&&<path key={i} data-logic-preview-edge d={['M',from.x+120,from.y+24,'L',to.x,to.y+24+e.port*26].join(' ')}
    fill="none" stroke="#467395" strokeWidth="3"/>})}
  {diagram.nodes.map(n=>{
   const count=diagram.language==='SFC'?1:logicPorts(n.kind),label=n.label||n.name||n.id
   return <g key={n.id} data-logic-preview-node={n.kind} transform={'translate('+n.x+','+n.y+')'}>
    <rect width="120" height="67" rx="5" fill="#fff" stroke="#7594a9" strokeWidth="2"/>
    <text x="12" y="22" fontSize="16" fontWeight="700" fill="#213c56">{n.kind}</text>
    <text x="12" y="47" fontSize="12" fill="#30495d">{label.length>14?label.slice(0,13)+'…':label}</text>
    {Array.from({length:count},(_,p)=><circle key={p} cx="0" cy={24+p*26} r="4" fill="#285a81"/>)}
    {n.kind!=='OUTPUT'&&<circle cx="120" cy="24" r="4" fill="#285a81"/>}
   </g>
  })}
 </svg>
}

export function LogicComponentFacts({diagram,language}:{diagram:LogicDiagram;language:'ru'|'kk'}){
 const kk=language==='kk'
 return <dl>
  <dt>{kk?'Сызба тілі':'Язык схемы'}</dt><dd>{diagram.language}</dd>
  <dt>{kk?'Құрамы':'Состав'}</dt><dd>{diagram.nodes.length} {kk?'блок':'бл.'} · {diagram.edges.length} {kk?'байланыс':'связ.'}</dd>
  <dt>{kk?'Нұсқау':'Инструкция'}</dt><dd>{kk?'Сызбаны сол тілде аш. Көшірмені қосып, кірістер мен шығыстардың байланысын тексер.':
   'Открой схему на том же языке. Добавь копию и проверь привязки входов и выходов.'}</dd>
 </dl>
}
