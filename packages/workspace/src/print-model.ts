export const limits = {
  count:10_000, other:10_000, fixed:1_000_000, unit:1_000_000, budget:10_001_000_000
} as const;
export type CostKey = keyof typeof limits;
export const costs = Object.keys(limits) as CostKey[];
export const layouts = ['top','bottom'] as const;
export const titleLimit = 42;
export const noteLimit = 360;
export const shapes = ['circle','leaf','triangle','square'] as const;
export const grid = 4;
export const paper = '#fff4d9';

export type Cover = {
  v:1;
  title:string;
  layout:typeof layouts[number];
  ink:string;
  accent:string;
  // 0 = paper, 1..4 = first ink, 5..8 = second ink.
  tiles:number[];
  note:string;
};
export type PrintPlan = Cover & Record<CostKey,number>;
export type PrintDraft = Cover & Record<CostKey,string>;

export function emptyPrint():PrintPlan {
  return {
    v:1,title:'Журнал',layout:'bottom',ink:'#183e54',accent:'#d65331',
    tiles:[2,5,7,2, 5,3,2,5, 3,6,1,7, 6,1,7,2],note:'',
    count:10,other:20,fixed:600,unit:120,budget:2500
  };
}

export const firstCoverPalette=['#183e54','#b33e25'] as const;

// One real sample shared by the two entrances and the actual cover editor.
export function firstCover(lang:'ru'|'kk',swapped=false):PrintPlan {
  const [first,second]=firstCoverPalette;
  return {...emptyPrint(),title:lang==='ru'?'Моя история':'Менің оқиғам',
    ink:swapped?second:first,accent:swapped?first:second};
}

function inRange(field:CostKey,n:unknown):n is number {
  const min=field==='count'||field==='other'?1:0;
  return typeof n==='number' && Number.isSafeInteger(n) && n>=min && n<=limits[field];
}
function singleLine(s:unknown,max:number):s is string {
  return typeof s==='string' && s.length<=max && !/[\u0000-\u001f\u007f-\u009f\ud800-\udfff\u2028\u2029]/u.test(s);
}
function isInk(s:unknown) {
  return typeof s==='string' && /^#[0-9a-f]{6}$/i.test(s);
}
// W3C WCAG 2.2 contrast ratio for opaque sRGB colors; this measure alone
// cannot tell which shape a particular person sees first.
export function contrastRatio(a:string,b:string) {
  const luminance=(color:string)=>{
    const [r,g,b]=[1,3,5].map(i=>{
      const s=parseInt(color.slice(i,i+2),16)/255;
      return s<=0.04045?s/12.92:((s+0.055)/1.055)**2.4;
    });
    return .2126*r!+.7152*g!+.0722*b!;
  };
  const x=luminance(a),y=luminance(b);
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}

// A quiet hint about near-identical pigments, not a readability score.
export function closeColors(a:string,b:string) {
  return [1,3,5].every(i=>Math.abs(parseInt(a.slice(i,i+2),16)-parseInt(b.slice(i,i+2),16))<=24);
}
const keys=Object.keys(emptyPrint());
export function isPrint(value:unknown):value is PrintPlan {
  if(!value || typeof value!=='object' || Array.isArray(value) ||
    Object.keys(value).length!==keys.length || !keys.every(k=>Object.hasOwn(value,k))) return false;
  const row=value as Record<string,unknown>;
  const tiles=row.tiles;
  return row.v===1 && layouts.some(k=>k===row.layout) && singleLine(row.title,titleLimit) &&
    singleLine(row.note,noteLimit) && isInk(row.ink) && isInk(row.accent) &&
    Array.isArray(tiles) && tiles.length===grid*grid && Object.keys(tiles).length===grid*grid &&
    Array.from(tiles).every(t=>Number.isInteger(t) && t>=0 && t<=2*shapes.length) &&
    costs.every(k=>inRange(k,row[k]));
}

export function toDraft(plan:PrintPlan):PrintDraft {
  return {...plan,count:String(plan.count),other:String(plan.other),fixed:String(plan.fixed),
    unit:String(plan.unit),budget:String(plan.budget)};
}
export function parseCost(key:CostKey,raw:string) {
  if(raw.length>String(limits[key]).length || !/^[0-9]+$/.test(raw)) return null;
  const n=Number(raw);
  return inRange(key,n)?n:null;
}
export function toPlan(draft:PrintDraft):PrintPlan|null {
  const plan={...draft,...Object.fromEntries(costs.map(k=>[k,parseCost(k,draft[k])]))};
  return isPrint(plan)?plan:null;
}
export function changeTile(tiles:number[],index:number,brush:number|null=null) {
  return tiles.map((value,i)=>i===index?(brush??(value+1)%(2*shapes.length+1)):value);
}

// Whole tenge only. The largest product is 10^10, well below Number.MAX_SAFE_INTEGER.
// A comparison is an alternative order, never a second batch added to the first.
export function quote(plan:PrintPlan,order:'count'|'other'='count') {
  const copies=plan[order];
  const printing=copies*plan.unit;
  const total=plan.fixed+printing;
  const balance=plan.budget-total;
  return {copies,printing,total,balance,perCopyFloor:Math.floor(total/copies),remainder:total%copies};
}
