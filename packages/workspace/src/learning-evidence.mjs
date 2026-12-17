// Versioned local evidence, from a committed project revision. It carries the
// numerical experiment only: no project contents, private notes, or live refs.
const finite=(x,lo,hi)=>typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi;
const id=(x)=>typeof x==='string'&&/^[a-zA-Z0-9:_-]{1,110}$/.test(x);
const close=(a,b)=>Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
/** @typedef {{version:1;kind:'photometry-v1';project:string;revision:number;record:string;recordVersion:1;at:string;distanceA:number;distanceB:number;luminosityA:number;luminosityB:number;background:number;subtract:boolean;signalA:number;signalB:number}} LearningEvidence */
/** @param {unknown} input @returns {LearningEvidence|null} */
export function readLearningEvidence(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const e=input;
 if(Object.keys(e).length!==15||e.version!==1||e.kind!=='photometry-v1'||!id(e.project)||!id(e.record)||
   !Number.isSafeInteger(e.revision)||e.revision<1||e.recordVersion!==1||typeof e.at!=='string'||
   !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(e.at)||!Number.isFinite(Date.parse(e.at))||new Date(e.at).toISOString()!==e.at||
   !finite(e.distanceA,1,20)||!finite(e.distanceB,1,20)||
   !finite(e.luminosityA,.1,8)||!finite(e.luminosityB,.1,8)||
   !finite(e.background,0,1)||typeof e.subtract!=='boolean'||
   !finite(e.signalA,0,9)||!finite(e.signalB,0,9))return null;
 const background=e.subtract?0:e.background;
 if(!close(e.signalA,e.luminosityA/e.distanceA**2+background)||!close(e.signalB,e.luminosityB/e.distanceB**2+background))return null;
 return {version:1,kind:e.kind,project:e.project,revision:e.revision,record:e.record,recordVersion:1,at:e.at,
  distanceA:e.distanceA,distanceB:e.distanceB,luminosityA:e.luminosityA,luminosityB:e.luminosityB,
  background:e.background,subtract:e.subtract,signalA:e.signalA,signalB:e.signalB};
}
export function photometryOutcome(input){
 const e=readLearningEvidence(input);
 if(!e)return 'unavailable';
 if(!close(e.distanceB,2*e.distanceA))return 'distance';
 if(!close(e.luminosityA,e.luminosityB))return 'luminosity';
 if(!e.subtract&&e.background>0)return 'background';
 return close(e.signalA/e.signalB,4)?'controlled':'measurement';
}
