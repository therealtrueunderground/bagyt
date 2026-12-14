/** Author-built solid geometry shared by Studio and Community. Units = floor cells. */
import { circuit, facing, limits, ports, type Part, type Project } from './lab-system-model.ts'
import type { Frame } from './lab-motion'

export type Point = [number, number, number] // x, elevation, z
export type Solid = {
  centre: Point; size: Point; angle: number; colour: string; id: number
}
export type Caption = { p: Point; text: string; colour: string; id: number }
export type Geometry = { solids: Solid[]; labels: Caption[] }
export type SceneOptions = { selected?: number|undefined; invalid: readonly number[]; grid: boolean; labels: boolean; compact?: boolean }
const alloy = '#b8c5cc', rail='#768b99', dark='#344b5c', black='#1e3443', brass='#dc8c33', teal='#147967'
const tint='#d6e5ea', paper='#f4f7f7', cobalt='#2b64a0', scarlet='#b33627'
const names: Record<Part['kind'], string> = {
  source:'→', conveyor:'→', sensor:'x', sorter:'A/B', bin:'', battery:'V', motor:'M', lamp:'L', switch:'S',
  compare:'≥', and:'&', not:'¬', chart:'f(x)', classifier:'ML', loop:'↻',
}
export function buildScene(p: Project, frame: Frame, options: SceneOptions): Geometry {
  const solids: Solid[] = [], labels: Caption[] = []
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,colour:string,angle=0,id=0) => {
    solids.push({centre:[x,y,z],size:[w,h,d],angle,colour,id})
  }
  const route=(x:number,z:number,x2:number,z2:number,y:number,w:number,h:number,colour:string,id=0) => {
    box((x+x2)/2,y,(z+z2)/2,Math.hypot(x2-x,z2-z),h,w,colour,Math.atan2(z2-z,x2-x),id)
  }
  if (options.grid) {
    box((limits.columns-1)/2,-.029,(limits.rows-1)/2,limits.columns,.048,limits.rows,'#e8edef')
    for (let col=0;col<=limits.columns;col++) {
      box(col-.5,.001,(limits.rows-1)/2,.009,.004,limits.rows,'#c4d0d6')
    }
    for (let row=0;row<=limits.rows;row++) {
      box((limits.columns-1)/2,.001,row-.5,limits.columns,.004,.009,'#c4d0d6')
    }
  }
  const byId=new Map(p.parts.map(n=>[n.id,n]))
  for (const w of p.wires) {
    const a=byId.get(w.from), b=byId.get(w.to)
    if (!a || !b) continue
    const type=ports[a.kind].output[w.output]
    if (type==='item') {
      const lane=w.output==='yes'?teal:w.output==='no'?brass:rail
      route(a.col,a.row,b.col,b.row,.36,.46,.072,lane)
      const dx=b.col-a.col, dz=b.row-a.row, length=Math.hypot(dx,dz)
      for (const side of [-1,1]) {
        const x=side*dz*.218/length, z=-side*dx*.218/length
        route(a.col+x,a.row+z,b.col+x,b.row+z,.407,.026,.028,alloy)
      }
    } else {
      const c=type==='return'?dark:type==='power'?scarlet:type==='boolean'?teal:cobalt
      const offset=w.output==='back'?.28: w.output==='value'?-.19:0
      // Orthogonal, isolated floor conduits. The electrical path is still
      // governed by typed connections, never by intersecting two lines.
      const x=a.col+(b.col-a.col)*.52+offset
      route(a.col,a.row+offset,x,a.row+offset,.074,.043,.043,c)
      if (a.row!==b.row) route(x,a.row+offset,x,b.row+offset,.074,.043,.043,c)
      route(x,b.row+offset,b.col,b.row+offset,.074,.043,.043,c)
    }
  }
  for (const n of p.parts) {
    const angle=facing(p,n)*Math.PI/2
    const cos=Math.cos(angle),sin=Math.sin(angle)
    // Preserve snap anchors, port/cargo height and the full-cell selection ring.
    let scale=1
    const solid=(x:number,y:number,z:number,w:number,h:number,d:number,colour:string,rotation=0) => {
      box(n.col+scale*(x*cos-z*sin),y,n.row+scale*(x*sin+z*cos),scale*w,h,scale*d,colour,angle+rotation,n.id)
    }
    const active=frame.current?.node===n.id
    const bad=options.invalid.includes(n.id)
    const selected=options.selected===n.id
    if (selected || bad || active) {
      const colour=bad?scarlet:active?teal:cobalt
      for (const s of [-1,1]) {
        solid(.46*s,.02,0,.038,.024,.95,colour)
        solid(0,.02,.46*s,.95,.024,.038,colour)
      }
    }
    scale=(n.footprintPct ?? 100)/100
    solid(.025,.012,.033,.825,.011,.73,'#b9c8ce')
    let top=.72, badge=names[n.kind]
    if (['conveyor','sensor','sorter','source'].includes(n.kind)) {
      const span=n.kind==='conveyor'?.95:.78
      for (const s of [-1,1]) {
        solid(0,.318,.293*s,span,.145,.056,alloy)
        for (const end of [-1,1]) {
          solid(end*span*.38,.154,.266*s,.072,.298,.081,rail)
          if (!options.compact) solid(end*span*.38,.045,.268*s,.14,.04,.14,black)
        }
      }
      solid(0,.364,0,span,.094,.535,n.kind==='sorter'?dark:'#476273')
      if (n.kind==='conveyor') {
        top=.48
        for (let i=0;i<7;i++) {
          const x=(((i+.12)/7+(active?frame.beltPhase:0))%1-.5)*.91
          solid(x,.416,0,.026,.008,.503,rail)
        }
        for (const s of [-1,1]) {
          solid(.052,.427,s*.06,.19,.007,.034,'#e8f0f1',-.64*s)
        }
        solid(.315,.25,.351,.171,.152,.103,n.enabled===false?scarlet:teal)
        badge=(n.enabled===false?'▮▮':'×'+n.value)
      } else if (n.kind==='source') {
        top=.84
        solid(-.306,.565,0,.092,.398,.683,alloy)
        for(const s of [-1,1]) solid(-.089,.556,s*.323,.51,.342,.06,rail)
        for(let i=0;i<2;i++) {
          solid(-.057,.502+i*.183,0,.333,.167,.36,i?brass:'#c17c33')
          solid(-.044,.59+i*.183,0,.052,.009,.35,'#f3d399')
        }
      } else if (n.kind==='sensor') {
        top=.983
        for(const s of [-1,1]) {
          solid(0,.63,s*.301,.107,.588,.067,cobalt)
          solid(0,.595,s*.26,.092,.091,.056,active?'#fbd575':dark)
        }
        solid(0,.928,0,.12,.098,.668,cobalt)
        solid(0,.999,0,.069,.052,.129,active?'#41e5a3':teal)
        if (active) solid(0,.58,0,.019,.014,.506,'#ad462d')
        if (frame.readings.has(n.id)) badge='x='+frame.readings.get(n.id)
      } else {
        top=.747
        const decision=frame.gates.get(n.id)
        const alpha=decision===undefined?0:decision?-.54:.54
        solid(0,.488,0,.67,.105,.056,decision===undefined?alloy:decision?teal:brass,alpha)
        solid(-.105,.46,-.312,.151,.183,.107,teal)
        solid(-.105,.46,.312,.151,.183,.107,brass)
        if (decision!==undefined) badge=decision?'→ A':'→ B'
      }
    } else if (n.kind==='bin') {
      const count=frame.bins.get(n.id)??0
      const input=p.wires.find(w=>w.to===n.id && w.input==='in')
      const branch=input?.output==='yes'?'A':input?.output==='no'?'B':''
      const colour=branch==='A'?teal:branch==='B'?'#b16a25':cobalt
      solid(0,.078,0,.83,.104,.75,rail)
      for(const s of [-1,1]) {
        solid(.384*s,.237,0,.061,.321,.747,colour)
        solid(0,.237,.351*s,.728,.321,.045,colour)
        solid(.385*s,.406,0,.072,.045,.776,alloy)
        solid(0,.406,.35*s,.767,.045,.068,alloy)
      }
      for (let i=0;i<Math.min(8,count);i++) {
        const x=i%2?.162:-.162, z=i%4>1?.155:-.155, y=.216+Math.floor(i/4)*.184
        solid(x,y,z,.29,.166,.261,i%2?'#d78d40':'#edb05c')
        if(!options.compact) solid(x,y+.085,z,.051,.008,.272,'#f7dbad')
      }
      badge=(branch?branch+' · ':'')+count+'/'+n.value
      top=.588
    } else {
      solid(0,.085,0,.779,.124,.666,alloy)
      const on=(n.kind==='lamp'||n.kind==='motor') && circuit(p,n).current>0
      top=.6
      if(n.kind==='battery') {
        solid(0,.303,0,.596,.368,.443,black)
        solid(0,.517,0,.616,.075,.451,rail)
        solid(.181,.59,0,.095,.101,.115,scarlet)
        solid(-.181,.59,0,.095,.101,.115,dark)
        badge=n.value+' V'
      } else if(n.kind==='switch') {
        for(const s of [-1,1])solid(s*.215,.219,0,.109,.197,.167,dark)
        solid(0,.322,0,.53,.055,.132,n.value?teal:brass,n.value?0:-.78)
        badge=n.value?'1':'0'
      } else if(n.kind==='lamp') {
        solid(0,.25,0,.31,.244,.29,dark)
        solid(0,.444,0,.349,.241,.352,on?'#ffcc43':tint,Math.PI/4)
        solid(0,.577,0,.228,.061,.23,on?'#ffed93':alloy)
        badge=on?'1':'0'
      } else if(n.kind==='motor') {
        solid(-.058,.31,0,.408,.36,.388,cobalt)
        for(const s of [-1,0,1])solid(-.083+.099*s,.307,0,.032,.39,.413,rail)
        solid(.234,.302,0,.23,.08,.08,on?teal:alloy)
        badge=on?'M · 1':'M · 0'
      } else {
        solid(0,.278,0,.668,.265,.528,cobalt)
        solid(0,.422,0,.492,.04,.357,paper)
        for(const side of [-1,1]) for(const s of [-1,0,1])solid(side*.341,.258,s*.141,.071,.112,.069,brass)
        if (n.kind==='chart') for(let i=0;i<4;i++) {
          const h=.05+i*.05
          solid(-.159+i*.11,.448+h*.5,0,.054,h,.067,teal)
        }
        if(n.kind==='loop'||n.kind==='compare')badge+=n.value
      }
    }
    if (options.labels || selected || active || bad) {
      labels.push({p:[n.col,top+.087,n.row], id:n.id, text:(bad?'! ':'')+'#'+n.id+(badge?' '+badge:''),colour:bad?scarlet:selected?cobalt:active?teal:dark})
    }
  }
  return {solids,labels}
}

export function cargo(frame: Frame): Solid[] {
  if(!frame.parcel) return []
  const {x,y,z,width,id}=frame.parcel
  const span=.213+Math.sqrt(width/99)*.228
  return [
    {centre:[x,y,z],size:[span,.246,.302],angle:0,colour:'#e69837',id},
    {centre:[x,y+.126,z],size:[.052,.009,.306],angle:0,colour:'#fae0ae',id},
  ]
}
