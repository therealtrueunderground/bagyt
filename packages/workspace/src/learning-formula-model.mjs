// Worked inputs are data for known educational instruments, not executable
// expressions or arbitrary editor addresses.
/** @typedef {{kind:'photometry-pair',distanceA:number,distanceB:number,luminosity:number,background:number,expected:number}} PhotometryExample */
/** @typedef {{kind:'sample-mean',values:number[],size:number,seed:number,expected:number}} MeanExample */
/** @typedef {PhotometryExample|MeanExample} FormulaExample */
const n=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
const matches=(got,want)=>Math.abs(got-want)<=1e-10*Math.max(1,Math.abs(got));
/** @param {unknown} value @returns {FormulaExample|null} */
export function readFormulaExample(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 /** @type {Record<string, unknown>} */
 const e=value;
 if(e.kind==='photometry-pair'){
  const {distanceA,distanceB,luminosity,background,expected}=e;
  if(Object.keys(e).length===6&&n(distanceA,1,20)&&n(distanceB,1,20)&&distanceA!==distanceB&&
   n(luminosity,.1,8)&&n(background,0,1)&&n(expected,0,400)&&matches((distanceB/distanceA)**2,expected))
   return {kind:'photometry-pair',distanceA,distanceB,luminosity,background,expected};
 }
 if(e.kind==='sample-mean'){
  const {values,size,seed,expected}=e;
  if(Object.keys(e).length===5&&Array.isArray(values)&&values.length>=2&&values.length<=24&&values.every(v=>n(v,-1000,1000))&&
   Number.isInteger(size)&&size>=2&&size<=values.length&&Number.isInteger(seed)&&n(seed,0,2147483647)&&
   n(expected,-1000,1000)&&matches(values.reduce((a,b)=>a+b,0)/values.length,expected))
   return {kind:'sample-mean',values:[...values],size,seed,expected};
 }
 return null;
}

const irradiance=['Вт/м²','Вт/м²'],power=['Вт','Вт'],length=['м','м'],ratio=['Безразмерное отношение','Өлшемсіз қатынас'];
const unitless=['Без единицы','Өлшемсіз'],count=['Количество','Сан'];
const quantities={
 'photometry-pair':{'F':irradiance,'L':power,'r':length,'F₀':irradiance,'L/L₀, r/r₀':ratio},
 'sample-mean':{'xᵢ':unitless,'n':count,'x̄':unitless},
};
export function checkFormulaUnits(kind,terms){
 const spec=typeof kind==='string'&&Object.hasOwn(quantities,kind)?quantities[kind]:null;
 return Boolean(spec&&Array.isArray(terms)&&terms.length===Object.keys(spec).length&&
  terms.every(t=>t&&Object.hasOwn(spec,t.symbol)&&t.unit?.ru===spec[t.symbol][0]&&t.unit?.kk===spec[t.symbol][1]));
}
