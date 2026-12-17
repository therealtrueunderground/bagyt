import type {StudioNotebookEntry as Entry} from './studio-notebook'
type Language='ru'|'kk'
export const lineColors=['#12669d','#985713'] as const
const model=(e:Entry)=>e.evidence?.model??e.legacyModel??null

/** Explicit allow-list. Never serialize the React details, source project,
 * other trials, raw training rows, draft, program or storage identifiers. */
export function notebookJSON(entries:readonly Entry[],language:Language){
 return JSON.stringify({format:'bagyt-observations-v1',language,entries:entries.map(e=>({
  id:e.id,at:e.at,title:e.title,prediction:e.prediction??'',conclusion:e.conclusion??'',
  model:model(e),evidence:e.evidence??null,measures:e.measures,series:e.series??null,
 }))},null,2)+'\n'
}

function csvValue(v:string|number){
 if(typeof v==='number')return String(v)
 // Typed negative readings stay numeric. Free text stays literal in spreadsheets.
 const s=/^\s*[=+\-@]/.test(v)?"'"+v:v
 return '"'+s.replaceAll('"','""')+'"'
}
export function notebookCSV(entries:readonly Entry[]){
 const rows:(string|number)[][]=[['record','date','title','prediction','conclusion','module','model','attachment',
  'kind','axis','measure','value','unit','coordinate','axis_unit']]
 for(const e of entries){
  const sheet=e.evidence
  const head=[e.id,e.at,e.title,e.prediction??'',e.conclusion??'',sheet?.module??'',model(e)??'',sheet?.attachment.format??'']
  if(sheet){
   for(const kind of ['parameters','results'] as const)
    for(const row of sheet.attachment[kind])rows.push([...head,kind,'',...row,'',''])
  }
  for(const m of e.measures)rows.push([...head,'display','',m.label,m.value,m.unit,'',''])
  const s=e.series
  if(s)for(const [x,y] of s.points)rows.push([...head,s.origin,s.xLabel,s.label,y,s.unit,x,s.xUnit])
 }
 return rows.map(r=>r.map(csvValue).join(',')).join('\r\n')+'\r\n'
}

export function chartScale(entries:readonly Entry[]){
 const points=entries.flatMap(e=>e.series?.points??[])
 const xs=points.map(x=>x[0]),ys=points.map(x=>x[1])
 const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(0,...ys),y1=Math.max(0,...ys)
 return {x0,x1,y0,y1,
  x:(n:number)=>x0===x1 ? .5 : (n-x0)/(x1-x0),y:(n:number)=>y0===y1 ? .5 : (y1-n)/(y1-y0)}
}

function xml(s:string){
 return s.replace(/[\u0000-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu,' ').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
const clip=(s:string,n:number)=>xml(Array.from(s).length>n?Array.from(s).slice(0,n-1).join('')+'…':s)

/** A standalone plot for ONE compatible axis group. All user content is
 * escaped text; geometry and style values come from the local renderer. */
export function notebookSVG(entries:readonly Entry[],language:Language){
 const s=entries[0]?.series
 if(!s||!entries.length||entries.length>2||entries.some(e=>!e.series?.points.length||
    e.series.label!==s.label||e.series.unit!==s.unit||e.series.xUnit!==s.xUnit||e.series.xLabel!==s.xLabel))throw Error('incompatible-axis')
 const scale=chartScale(entries),px=(n:number)=>148+scale.x(n)*760,py=(n:number)=>94+scale.y(n)*260
 const fmt=(n:number)=>Number(n.toPrecision(6)).toString()
 const yLabel=s.label+(s.unit?' ('+s.unit+')':''),xLabel=s.xLabel+(s.xUnit?' ('+s.xUnit+')':'')
 const metadata=entries.map(e=>({id:e.id,at:e.at,module:e.evidence?.module??null,model:model(e),series:e.series}))
 const height=436+entries.length*64
 const links=entries.map((e,i)=>{
  const a=e.series!,stroke=lineColors[i]!,dash=i?'stroke-dasharray="10 6"':''
  const coords=a.points.map(([x,y])=>px(x)+','+py(y))
  const point=a.points[0]!
  const y=432+i*64
  const origin=language==='ru'?(a.origin==='recorded'?'Запись':'Расчёт'):(a.origin==='recorded'?'Жазба':'Есеп')
  return '<polyline points="'+coords.join(' ')+'" fill="none" stroke="'+stroke+'" stroke-width="3" '+dash+'/>'+
   (coords.length===1?'<circle cx="'+px(point[0])+'" cy="'+py(point[1])+'" r="5" fill="'+stroke+'"/>':'')+
   '<path d="M36 '+y+'h54" stroke="'+stroke+'" stroke-width="4" '+dash+'/>'+
   '<text x="108" y="'+(y+5)+'" font-weight="bold">'+clip(e.title,68)+'</text>'+
   '<text x="108" y="'+(y+27)+'" font-size="14">'+xml([origin,e.at,e.evidence?.module,model(e)??(language==='ru'?'Версия неизвестна':'Нұсқасы белгісіз')].filter(Boolean).join(' · '))+'</text>'
 }).join('')
 return '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="'+height+'" viewBox="0 0 960 '+height+'" font-family="sans-serif" font-size="17" fill="#162d3d">'+
  '<title>'+xml(yLabel+' · '+xLabel)+'</title><metadata>'+xml(JSON.stringify(metadata))+'</metadata>'+
  '<rect width="100%" height="100%" fill="white"/><text x="36" y="42" font-size="23" font-weight="bold">BAĞYT · '+clip(yLabel,56)+'</text>'+
  '<path d="M148 94V354H908 M148 '+py(0)+'H908" fill="none" stroke="#738594"/>'+
  '<g text-anchor="end"><text x="136" y="'+(py(scale.y1)+5)+'">'+fmt(scale.y1)+'</text>'+
  (scale.y1===scale.y0?'':'<text x="136" y="359">'+fmt(scale.y0)+'</text>')+'</g>'+
  '<text x="'+px(scale.x0)+'" y="382">'+fmt(scale.x0)+'</text>'+
  (scale.x1===scale.x0?'':'<text x="908" y="382" text-anchor="end">'+fmt(scale.x1)+'</text>')+
  '<text x="528" y="405" text-anchor="middle">'+xml(xLabel)+'</text>'+links+'</svg>\n'
}
