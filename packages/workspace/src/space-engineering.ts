import {DT, EARTH_GRAVITY as G, type Vehicle} from './space-physics.ts'

// The catalogue is fictional and revision-locked to this classroom model.
// SI throughout, rotation in degrees around a module's long axis. Sizes are
// cylindrical envelopes, not measurements or plans for physical hardware.
export const PART_LIMIT = 48
export const KINDS = [
  'command','tank','engine','body','adapter','separator','solar','battery',
  'science','lander','legs','shield','parachute','payload','dock',
] as const
export type Kind = typeof KINDS[number]
export type Slot = {x:number; y:number; z:number}
export type Part = Slot & {id:string; kind:Kind; rotation:number; fill?:number; payload?:number}
export type Design = {parts:Part[]}

type Spec = {
  ru:string; kk:string; color:string; dryMass:number; height:number; radius:number; radial:boolean
  fuel:number; thrust:number; flow:number; battery:number; solar:number; power:number
  limit:number; heatLimit:number
}
function spec(ru:string, kk:string, color:string, dryMass:number, height:number, extras:Partial<Spec>={}): Spec {
  return {ru, kk, color, dryMass, height, radius:1, radial:false, fuel:0, thrust:0, flow:0,
    battery:0, solar:0, power:0, limit:200, heatLimit:1500, ...extras}
}

export const PARTS: Record<Kind,Spec> = {
  command: spec('Командный модуль','Басқару модулі','#e1eef8',800,2,{battery:3_600_000,power:100}),
  tank: spec('Топливный бак','Отын багы','#78d8cb',400,4.8,{fuel:12_800}),
  engine: spec('Двигатель','Қозғалтқыш','#ffb460',350,1.2,{thrust:260_000,flow:45}),
  body: spec('Секция корпуса','Корпус бөлігі','#b1c8dd',110,1.5),
  adapter: spec('Переходник','Жалғастырғыш','#88a3c4',36,.48),
  separator: spec('Разделитель ступеней','Саты ажыратқышы','#e8985d',55,.35),
  solar: spec('Солнечная панель','Күн тақтасы','#6596f9',28,.9,{radial:true,radius:.62,solar:320,limit:100,heatLimit:850}),
  battery: spec('Аккумулятор','Аккумулятор','#98beef',46,.54,{radial:true,radius:.35,battery:7_200_000}),
  science: spec('Научный прибор','Ғылыми аспап','#d1a4fb',38,.68,{radial:true,radius:.4,power:75,limit:90}),
  lander: spec('Посадочный модуль','Қону модулі','#dbb55d',320,1.8,{battery:1_800_000,power:35}),
  legs: spec('Посадочная опора','Қону тірегі','#c7d7ed',22,.98,{radial:true,radius:.28}),
  shield: spec('Теплозащита','Жылу қалқаны','#b69581',124,.42,{heatLimit:3000}),
  parachute: spec('Парашют','Парашют','#ff8b77',70,.55),
  payload: spec('Полезная нагрузка','Пайдалы жүк','#9ed887',24,.95,{radial:true,radius:.55}),
  dock: spec('Стыковочный узел','Түйісу торабы','#829fb7',64,.38,{power:5}),
}

export function emptyDesign(): Design { return {parts:[]} }

const axis = ({x,z}:Slot) => x===0 && z===0
const core = (d:Design) => d.parts.filter(axis).sort((a,b)=>a.y-b.y)
const same = (a:Slot,b:Slot) => a.x===b.x && a.y===b.y && a.z===b.z
const directions = [[1,0],[-1,0],[0,1],[0,-1]] as const
const radialFit = (kind:Kind, host:Part) => host.kind!=='separator' &&
  (PARTS[kind].radial || kind==='engine' || kind==='tank') && PARTS[kind].height<=PARTS[host.kind].height
const range = (n:unknown,max:number):n is number => typeof n==='number' && n>=0 && n<=max
function record(v:unknown):v is Record<string,unknown> {
  return !!v && typeof v==='object' && Object.getPrototypeOf(v)===Object.prototype
}
function validPart(p:unknown):p is Part {
  return record(p) && typeof p.id==='string' && /^[A-Za-z0-9_-]{1,64}$/.test(p.id) &&
    typeof p.kind==='string' && Object.hasOwn(PARTS,p.kind) &&
    Number.isInteger(p.y) && range(p.y,PART_LIMIT-1) &&
    typeof p.x==='number' && typeof p.z==='number' && Number.isInteger(p.x) && Number.isInteger(p.z) &&
    Math.abs(p.x)+Math.abs(p.z)<=1 && range(p.rotation,360) && p.rotation<360 &&
    Object.keys(p).every(k=>['id','kind','x','y','z','rotation'].includes(k) ||
      (k==='fill' && p.kind==='tank' && range(p.fill,1)) ||
      (k==='payload' && p.kind==='payload' && range(p.payload,5000)))
}

// Incomplete work is saveable. Unknown fields, detached modules, overlapping
// sockets or duplicate IDs aren't: they must never silently become a new craft.
export function isDesign(value:unknown):value is Design {
  if (!record(value) || Object.keys(value).length!==1 || !Object.hasOwn(value,'parts')) return false
  const {parts} = value
  if (!Array.isArray(parts) || parts.length>PART_LIMIT || Object.keys(parts).length!==parts.length ||
      !Object.keys(parts).every((k,i)=>k===String(i)) || !parts.every(validPart)) return false
  const stack = core({parts})
  return stack.every((p,i)=>p.y===i && !PARTS[p.kind].radial) &&
    new Set(parts.map(p=>p.id)).size===parts.length &&
    new Set(parts.map(p=>[p.x,p.y,p.z].join(','))).size===parts.length &&
    parts.every(p=>axis(p) || (!!stack[p.y] && radialFit(p.kind,stack[p.y]!)))
}

// Slots are integer addresses. y counts from the nose down, and an axial
// insertion moves the whole lower stack including everything attached to it.
export function sockets(d:Design,kind:Kind):Slot[] {
  if (d.parts.length>=PART_LIMIT || !Object.hasOwn(PARTS,kind)) return []
  const stack = core(d), targets:Slot[]=[]
  if (!PARTS[kind].radial) {
    for (let y=stack.length; y>=0; y--) targets.push({x:0,y,z:0})
  }
  for (const host of stack) {
    if (!radialFit(kind,host)) continue
    for (const [x,z] of directions) {
      const slot = {x,y:host.y,z}
      if (!d.parts.some(p=>same(p,slot))) targets.push(slot)
    }
  }
  return targets
}

export function addPart(d:Design,kind:Kind,x?:number,y?:number,z?:number):Design {
  const options=sockets(d,kind)
  const slot=x===undefined && y===undefined && z===undefined ? options[0] :
    options.find(p=>p.x===x && p.y===y && p.z===z)
  if (!slot) return d
  let serial=1
  while (d.parts.some(p=>p.id==='p'+serial)) serial++
  const part:Part={...slot,kind,id:'p'+serial,rotation:0}
  if (kind==='tank') part.fill=1
  if (kind==='payload') part.payload=500
  const parts=d.parts.map(p=>axis(slot) && p.y>=slot.y ? {...p,y:p.y+1} : p)
  return {parts:[...parts,part]}
}

export function removeParts(d:Design,ids:readonly string[]):Design {
  const removed=core(d).filter(p=>ids.includes(p.id)).map(p=>p.y)
  const kept=d.parts.filter(p=>!ids.includes(p.id) && !removed.includes(p.y))
  if (kept.length===d.parts.length) return d
  return {parts:kept.map(p=>({...p,y:p.y-removed.filter(y=>y<p.y).length}))}
}

// Renderers receive actual centres in metres, with Y up, deck y=0, and Z
// towards the observer. Rotation doesn't change the axisymmetric envelopes.
function layout(d:Design) {
  const stack=core(d)
  const joints=Array<number>(stack.length+1).fill(0)
  for (let i=stack.length-1;i>=0;i--) joints[i]=joints[i+1]!+PARTS[stack[i]!.kind].height
  return (kind:Kind,s:Slot,insertion:boolean):Slot=>{
    if (insertion && axis(s)) return {x:0,y:joints[s.y]!,z:0}
    const offset=PARTS[stack[s.y]!.kind].radius+PARTS[kind].radius
    return {x:s.x*offset, y:(joints[s.y]!+joints[s.y+1]!)/2, z:s.z*offset}
  }
}

export function positions(d:Design):Part[] {
  const place=layout(d)
  return d.parts.map(p=>({...p,...place(p.kind,p,false)}))
}

export function socketPosition(d:Design,kind:Kind,slot:Slot):Slot {
  return layout(d)(kind,slot,true)
}

export function massOf(p:Part) {
  const spec=PARTS[p.kind]
  const fuel=spec.fuel*(p.fill??1)
  const payload=p.kind==='payload' ? p.payload??500 : 0
  return {mass:spec.dryMass+fuel+payload, dryMass:spec.dryMass+payload, fuel, payload}
}

// A separator leaves with the stack below it. Stages always run bottom
// first, with the same component IDs in the editor and in flight.
function splitStages(d:Design) {
  const boundaries=core(d).filter(p=>p.kind==='separator' && p.y>0).map(p=>p.y).reverse()
  const levels=[...boundaries,0]
  return levels.map((level,i)=>d.parts.filter(p=>p.y>=level && (!i || p.y<levels[i-1]!)))
}

export function activeDesignAtStage(d:Design,stageIndex:number,detached=false):Design {
  if (!stageIndex && !detached) return d
  const groups=splitStages(d)
  const keep=detached ? groups[stageIndex]??[] : groups.slice(stageIndex).flat()
  const ids=new Set(keep.map(p=>p.id))
  const base=detached ? Math.min(...keep.map(p=>p.y)) : 0
  return {parts:d.parts.filter(p=>ids.has(p.id)).map(p=>base ? {...p,y:p.y-base} : p)}
}

function envelope(parts:Part[]) {
  const weighted=parts.map(p=>({...p,...massOf(p),spec:PARTS[p.kind]}))
  const sum=(fn:(p:typeof weighted[number])=>number)=>weighted.reduce((s,p)=>s+fn(p),0)
  const mass=sum(p=>p.mass)
  const extent=(key:'x'|'z')=>!parts.length ? 0 :
    Math.max(...weighted.map(p=>p[key]+p.spec.radius))-Math.min(...weighted.map(p=>p[key]-p.spec.radius))
  const mean=(key:keyof Slot)=>mass ? sum(p=>p.mass*p[key])/mass : 0
  const center={x:mean('x'), y:mean('y'), z:mean('z')}
  const offAxis=(p:Part)=>(p.x-center.x)**2+(p.z-center.z)**2
  // Parallel-axis theorem. The two transverse moments are averaged; the
  // moment around the long axis is kept distinct. Frozen at stage ignition.
  const inertia=sum(p=>p.mass*((3*p.spec.radius**2+p.spec.height**2)/12+(p.y-center.y)**2+offAxis(p)/2))
  const rollInertia=sum(p=>p.mass*(p.spec.radius**2/2+offAxis(p)))
  // Viewed nose-on, cylinders in one column nest; neighbouring columns
  // touch the core tangentially and are mutually disjoint.
  const columns=new Map<string,number>()
  for (const p of weighted) {
    const key=Math.sign(p.x)+','+Math.sign(p.z)
    columns.set(key,Math.max(columns.get(key)??0,p.spec.radius))
  }
  const area=[...columns.values()].reduce((s,r)=>s+Math.PI*r*r,0)
  return {
    mass,dryMass:sum(p=>p.dryMass),payload:sum(p=>p.payload),fuel:sum(p=>p.fuel),
    width:extent('x'), depth:extent('z'), height:sum(p=>axis(p)?p.spec.height:0),
    volume:sum(p=>Math.PI*p.spec.radius**2*p.spec.height),center,inertia,rollInertia,area,
    battery:sum(p=>p.spec.battery),solar:sum(p=>p.spec.solar),power:sum(p=>p.spec.power),
  }
}

// Vacuum impulse for the active stage only. mass includes everything still
// carried (including reserved propellant); fuel is what this burn can spend.
export function idealDeltaV(thrust:number,flow:number,mass:number,fuel:number) {
  return flow && fuel ? -(thrust/flow)*Math.log1p(-fuel/mass) : 0
}
export function analyze(d:Design) {
  if (!isDesign(d)) throw new RangeError('Invalid laboratory design')
  const groups=splitStages(d)
  const placed=positions(d)
  const total=envelope(placed)
  const issues:{ru:string;kk:string;blocking:boolean}[]=[]
  const issue=(ru:string,kk:string,blocking=true)=>issues.push({ru,kk,blocking})
  const stack=core(d)
  if (!groups.at(-1)?.some(p=>p.kind==='command')) {
    issue('Нужен командный модуль в верхней ступени.','Жоғарғы сатыға басқару модулі қажет.')
  }
  if (stack.some((p,i)=>p.kind==='separator' && (!i || !stack[i+1] || stack[i+1]!.kind==='separator'))) {
    issue('Разделитель ставят между ступенями.','Ажыратқыш сатылардың арасына қойылады.')
  }

  const stages=groups.filter(g=>g.length).map((group,index)=>{
    const after=new Set(groups.slice(index).flat().map(p=>p.id))
    const active=index ? envelope(placed.filter(p=>after.has(p.id))) : total
    const has=(kind:Kind)=>group.some(p=>p.kind===kind)
    const sum=(fn:(p:Part)=>number)=>group.reduce((s,p)=>s+fn(p),0)
    const fuel=sum(p=>massOf(p).fuel), capacity=sum(p=>PARTS[p.kind].fuel)
    const thrust=sum(p=>PARTS[p.kind].thrust), flow=sum(p=>PARTS[p.kind].flow)
    const fired=placed.filter(p=>p.kind==='engine' && group.some(q=>p.id===q.id))
    const offset=(k:'x'|'z',center=active.center)=>thrust ? center[k]-
      fired.reduce((s,p)=>s+p[k]*PARTS[p.kind].thrust,0)/thrust : 0
    const lateralOffset=offset('x'), yawOffset=offset('z')
    const lander=has('lander') ? envelope(placed.filter(p=>group.some(q=>q.id===p.id))) : null
    const limit=Math.min(...group.map(p=>PARTS[p.kind].limit))
    const heatLimit=has('shield') ? PARTS.shield.heatLimit : Math.min(...group.map(p=>PARTS[p.kind].heatLimit))
    const stage={
      dryMass:sum(p=>massOf(p).dryMass), fuel, thrust, flow,
      area:active.area, inertia:active.inertia, rollInertia:active.rollInertia,
      lateralOffset, yawOffset, limit, heatLimit,
      ...(lander && {detached:{area:lander.area, inertia:lander.inertia, rollInertia:lander.rollInertia,
        lateralOffset:offset('x',lander.center), yawOffset:offset('z',lander.center)}}),
      battery:sum(p=>PARTS[p.kind].battery), solar:sum(p=>PARTS[p.kind].solar), power:sum(p=>PARTS[p.kind].power),
      sciencePower:sum(p=>p.kind==='science' ? PARTS.science.power : 0),
      parachute:240*group.filter(p=>p.kind==='parachute').length, legs:has('legs'),
      shield:has('shield'), docking:has('dock'), lander:has('lander'), science:has('science'),
    }
    // Preserve nominal fields for the integrator. A nearly empty tank may
    // not sustain rated flow even for the first tick at full throttle.
    const mass=active.mass
    const initialFlow=Math.min(fuel,flow*DT)/DT
    const initialThrust=initialFlow ? thrust*initialFlow/flow : 0
    const dv=idealDeltaV(thrust,flow,mass,fuel)
    const n=index+1
    if (!thrust && (index===0 || fuel>0)) issue('Ступень '+n+': добавь двигатель.',n+'-саты: қозғалтқыш қос.')
    if (thrust && !capacity) issue('Ступень '+n+': нужен бак.',n+'-саты: бак қажет.')
    else if (thrust && !fuel) issue('Ступень '+n+': бак пуст.',n+'-саты: бак бос.',false)
    if (group.some(p=>axis(p) && p.kind==='engine' && group.some(q=>q.y>p.y))) {
      issue('Ступень '+n+': под двигателем есть деталь. Перемести двигатель вниз.',
        n+'-саты: қозғалтқыштың астында бөлшек бар. Қозғалтқышты төмен жылжыт.',false)
    }
    if (Math.hypot(lateralOffset,yawOffset)>1e-6) issue(
      'Ступень '+n+': тяга смещена от центра масс. Проверь симметрию.',
      n+'-саты: тарту күші масса центрінен ығысқан. Симметрияны тексер.',false)
    return {...stage,partIds:group.map(p=>p.id),mass,capacity,
      usableCapacity:flow ? capacity : 0,initialFlow,initialThrust,
      twr:initialThrust/(mass*G),acceleration:initialThrust/mass-G,
      burnTime:flow ? fuel/flow : 0, deltaV:dv,
    }
  })
  const first=stages[0]
  const weight=G*total.mass
  const nominal=first?.thrust??0, thrust=first?.initialThrust??0
  if (thrust>0 && thrust<=weight) issue(
    'Пока тяга не превышает вес, аппарат не оторвётся от опоры. Сравни массу и запас топлива.',
    'Тарту күші салмақтан аспайынша аппарат көтерілмейді. Масса мен отын қорын салыстыр.',false)
  const limit=stages.length ? Math.min(...stages.map(s=>s.limit)) : 0
  const load=total.mass ? thrust/total.mass : 0
  if (load>limit) issue('Полная тяга превысит предел нагрузки. Проверь регулятор.',
    'Толық тарту күші жүктеме шегінен асады. Реттегішті тексер.',false)
  const vehicle:Vehicle={stages}
  return {...total,stages,vehicle,issues,canLaunch:!issues.some(i=>i.blocking),
    weight,thrust,nominal,flow:first?.initialFlow??0,limit,load,
    defaultPower:total.power-stages.reduce((sum,s)=>sum+s.sciencePower,0),
    acceleration:first?.acceleration??0,twr:first?.twr??0,
    heatLimit:stages.length ? Math.min(...stages.map(s=>s.heatLimit)) : 0,
    burnTime:stages.reduce((sum,s)=>sum+s.burnTime,0),deltaV:stages.reduce((sum,s)=>sum+s.deltaV,0),
  }
}

export type Engineering = ReturnType<typeof analyze>

// Inverse ideal equation for a chosen stage, with later stages still aboard.
// "minimum" is a different loadout, not the amount burned with today's load.
export function fuelBudget(stage:Engineering['stages'][number],target:number) {
  if (!stage.thrust || !stage.flow || !Number.isFinite(target) || target<0 || target>100_000) return null
  const exponent=target*stage.flow/stage.thrust
  const minimum=(stage.mass-stage.fuel)*Math.expm1(exponent)
  // Exhaustion leaves exactly zero, even if log/exp round in opposite directions.
  const used=target>=stage.deltaV ? stage.fuel : Math.min(stage.fuel,-stage.mass*Math.expm1(-exponent))
  return {minimum,used,left:stage.fuel-used,shortfall:Math.max(0,target-stage.deltaV)}
}
