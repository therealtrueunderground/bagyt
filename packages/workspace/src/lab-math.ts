// Bounded scalar arithmetic for experiments. No object paths, implicit
// multiplication, user-defined calls, assignment, scripting or I/O.
const functions:Record<string,(x:number)=>number>={
  sin:Math.sin, cos:Math.cos, tan:Math.tan, asin:Math.asin, acos:Math.acos, atan:Math.atan,
  sqrt:Math.sqrt, abs:Math.abs, ln:Math.log, log:Math.log10, exp:Math.exp,
}
const constants:Record<string,number>={pi:Math.PI,e:Math.E}
const priority:Record<string,number>={'+':1,'-':1,'*':2,'/':2,'^':4}
const numeric=/^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?/
const toNumber=(token:string)=>Number(token.replace(',','.'))

export function decimal(text:string) {
  const value=text.trim().replace('−','-')
  const unsigned=value.replace(/^[+-]/,'')
  if (!unsigned || numeric.exec(unsigned)?.[0]!==unsigned) return NaN
  return toNumber(value)
}

export function calculate(text:string,variables:Readonly<Record<string,number>>={}):number|null {
  if (!text || text.length>192) return null
  let tail=text.replaceAll('−','-').replaceAll('×','*').replaceAll('÷','/').replaceAll('π','pi')
  const tokens:string[]=[]
  while ((tail=tail.trimStart())) {
    const token=numeric.exec(tail)?.[0]??/^(?:[a-zA-Z]+|[()+*/%^\-])/.exec(tail)?.[0]
    if (!token || tokens.length>=96) return null
    tokens.push(token)
    tail=tail.slice(token.length)
  }
  let index=0
  function expression(min:number,depth:number):number {
    if (depth>32) return NaN
    const token=tokens[index++]
    if (!token) return NaN
    let x:number
    if (token==='+' || token==='-') x=(token==='-'?-1:1)*expression(3,depth+1)
    else if (token==='(' || Object.hasOwn(functions,token)) {
      if (token!=='(' && tokens[index++]!=='(') return NaN
      x=expression(1,depth+1)
      if (!Number.isFinite(x) || tokens[index++]!==')') return NaN
      if (token==='tan' && Math.abs(Math.cos(x))<1e-15) return NaN
      if (token!=='(') x=functions[token]!(x)
    } else if (Object.hasOwn(constants,token)) x=constants[token]!
    else if (Object.hasOwn(variables,token)) x=variables[token]!
    else x=toNumber(token)
    while (Number.isFinite(x)) {
      const op=tokens[index]
      if (op==='%') { x/=100; index++; continue }
      if (!op || !Object.hasOwn(priority,op) || priority[op]!<min) return x
      index++
      const rhs=expression(priority[op]!+(op==='^'?0:1),depth+1)
      if (!Number.isFinite(rhs)) return NaN
      if (op==='^' && x===0 && rhs===0) return NaN
      x=op==='+' ? x+rhs : op==='-' ? x-rhs : op==='*' ? x*rhs : op==='/' ? x/rhs : x**rhs
    }
    return NaN
  }
  const result=expression(1,0)
  return index===tokens.length && Number.isFinite(result) ? result : null
}

// Affine scales relative to the first member of each row. Time abbreviations
// are international SI-compatible symbols. NIST SP 811, Appendix B.8.
type Unit={label:string; scale:number; offset?:number}
const u=(label:string,scale=1,offset=0):Unit=>({label,scale,offset})
export const units:readonly (readonly Unit[])[]=[
  [u('м/с'),u('км/с',1000),u('км/ч',1/3.6)],
  [u('кг'),u('г',.001),u('т',1000)],
  [u('м'),u('км',1000),u('см',.01),u('мм',.001)],
  [u('м²'),u('км²',1e6),u('см²',.0001)],
  [u('м³'),u('л',.001),u('см³',1e-6)],
  [u('s'),u('min',60),u('h',3600)],
  [u('м/с²'),u('g₀',9.80665)],
  [u('Н'),u('кН',1000)],
  [u('Дж'),u('кДж',1000),u('МДж',1e6),u('кВт·ч',3_600_000)],
  [u('Вт'),u('кВт',1000)],
  [u('Па'),u('кПа',1000),u('атм',101325)],
  [u('K'),u('°C',1,273.15)],
  [u('кг/с'),u('кг/мин',1/60)],
  [u('рад'),u('°',Math.PI/180)],
]
export function convert(value:number,from:string,to:string) {
  const group=units.find(row=>row.some(u=>u.label===from))
  const a=group?.find(u=>u.label===from), b=group?.find(u=>u.label===to)
  if (!a||!b) return null
  const base=a.scale*value+(a.offset??0)
  if (group?.[0]?.label==='K' && base<0) return null
  const result=(base-(b.offset??0))/b.scale
  return Number.isFinite(result) ? result : null
}
