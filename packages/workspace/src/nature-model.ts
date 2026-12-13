export const traits = {
  shape:['unknown','oval','narrow','round'],
  edge:['unknown','smooth','toothed'],
  veins:['unknown','feather','fan'],
} as const;
export const traitNames = ['shape','edge','veins'] as const;
type Trait = typeof traitNames[number];
type Features = {[P in Trait]:typeof traits[P][number]};
export type Observation = Features & {
  source:'model'|'own';
  title:string;
  evidence:string;
  note:string;
};
export type Atlas = {v:1; pages:Observation[]};
export const atlasLimits={pages:12,title:80,evidence:480,note:720};

export function blankObservation():Observation {
  return {source:'own',title:'',shape:'unknown',edge:'unknown',veins:'unknown',evidence:'',note:''};
}

// Synthetic starter pages never become field data just because a feature was edited.
export function initialAtlas():Atlas {
  return {v:1,pages:[
    {...blankObservation(),source:'model',shape:'oval',edge:'smooth',veins:'feather'},
    {...blankObservation(),source:'model',shape:'oval',edge:'toothed',veins:'unknown'},
  ]};
}

function fields(x:unknown,keys:string[]):x is Record<string,unknown>{
  return x!==null && typeof x==='object' && !Array.isArray(x) &&
    Object.keys(x).length===keys.length && keys.every(k=>Object.hasOwn(x,k));
}
function text(x:unknown,n:number):x is string {
  return typeof x==='string' && x.length<=n &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ud800-\udfff]/u.test(x);
}
function validPage(x:unknown):x is Observation {
  return fields(x,['source','title','evidence','note',...traitNames]) &&
    (x.source==='model' || x.source==='own') &&
    text(x.title,atlasLimits.title) && !/[\t\n\r]/.test(x.title) &&
    text(x.note,atlasLimits.note) && text(x.evidence,atlasLimits.evidence) &&
    traitNames.every(t=>traits[t].some(option=>option===x[t]));
}
export function isAtlas(x:unknown):x is Atlas {
  if(!fields(x,['v','pages']) || x.v!==1 || !Array.isArray(x.pages)) return false;
  const pages=x.pages;
  if(pages.length<1 || pages.length>atlasLimits.pages || Object.keys(pages).length!==pages.length) return false;
  for(let i=0;i<pages.length;i++) if(!Object.hasOwn(pages,i) || !validPage(pages[i])) return false;
  return true;
}

// Missing observations are not negative observations, even if both are missing.
// No distance, species label or probability can be inferred from this record.
export function compareLeaves(a:Observation,b:Observation) {
  return traitNames.map(trait=>{
    const left=a[trait],right=b[trait];
    const result=left==='unknown'||right==='unknown'?'missing':left===right?'same':'different';
    return {trait,left,right,result} as const;
  });
}
