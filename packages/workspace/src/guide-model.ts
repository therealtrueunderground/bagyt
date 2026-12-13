export type GuideLanguage = 'ru' | 'kk';
export const audiences = ['family','friends','visitors'] as const;
export const strategies = ['undecided','keep','explain','adapt'] as const;
export const guideLimits = { stops:24, title:90, script:1200, note:360 } as const;

export type GuideStop = {
  title:string; // private cue, never read as translated content
  ru:string;
  kk:string;
  strategy:typeof strategies[number];
  note:string;
};
export type Guide = {
  v:1;
  audience:Record<GuideLanguage,typeof audiences[number]>;
  stops:GuideStop[];
};

export function emptyStop():GuideStop {
  return {title:'',ru:'',kk:'',strategy:'undecided',note:''};
}
export function emptyGuide():Guide {
  return {v:1,audience:{ru:'family',kk:'visitors'},stops:[emptyStop()]};
}

// An Atlas report is a starting script. Copy only the editable fields, not
// model parameters, personal notes or any alleged editing decisions.
export function fieldGuide(stops:readonly Pick<GuideStop,'title'|'ru'|'kk'>[]):Guide {
  return {v:1,audience:{ru:'family',kk:'family'},
    stops:stops.map(({title,ru,kk})=>({...emptyStop(),title,ru,kk}))};
}

// A starting script, not a private cue or a substitute translation.
export function guideProbe():Guide {
  return {v:1,audience:{ru:'visitors',kk:'visitors'},stops:[{
    ...emptyStop(),title:'Шаңырақ',
    ru:'Посмотри вверх. Видишь деревянный круг на самом верху юрты? Это шаңырақ.',
    kk:'Жоғары қарашы. Киіз үйдің төбесіндегі ағаш шеңберді көрдің бе? Бұл шаңырақ.'
  }]};
}

/** An editable starting point for the visible Charyn photograph. */
export function charynGuideProbe():Guide {
  return {v:1,audience:{ru:'visitors',kk:'visitors'},stops:[{
    ...emptyStop(),title:'Шарын / Чарын',
    ru:'Посмотри на скалы Чарынского каньона. Их выступы похожи на башни. Внизу между стенами петляет дорога.',
    kk:'Шарын шатқалының жартастарына қара. Шығыңқы тұстары мұнараға ұқсайды. Төменде жартастардың арасымен ирек жол өтеді.'
  }]};
}

function fields(value:unknown, keys:string[]):value is Record<string,unknown> {
  return !!value && typeof value==='object' && !Array.isArray(value) &&
    Object.keys(value).length===keys.length && keys.every(k=>Object.hasOwn(value,k));
}
function text(value:unknown,max:number,editing:boolean):value is string {
  return typeof value==='string' && value.length<=max &&
    (editing || !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uD800-\uDFFF]/u.test(value));
}
function validStop(stop:unknown,editing:boolean):stop is GuideStop {
  return fields(stop,['title','ru','kk','strategy','note']) &&
    text(stop.title,guideLimits.title,editing) && (editing || !/[\t\r\n]/u.test(stop.title)) &&
    text(stop.ru,guideLimits.script,editing) &&
    text(stop.kk,guideLimits.script,editing) && text(stop.note,guideLimits.note,editing) &&
    strategies.some(k=>k===stop.strategy);
}
// Validate the entire owned record before enabling any edit. Never strip future fields.
function validGuide(value:unknown,editing:boolean):value is Guide {
  if (!fields(value,['v','audience','stops']) || value.v!==1) return false;
  const {audience,stops}=value;
  return fields(audience,['ru','kk']) && audiences.some(a=>a===audience.ru) &&
    audiences.some(a=>a===audience.kk) && Array.isArray(stops) &&
    stops.length>=1 && stops.length<=guideLimits.stops &&
    Object.keys(stops).length===stops.length && stops.every(stop=>validStop(stop,editing));
}
export function isGuide(value:unknown):value is Guide {
  return validGuide(value,false);
}
// A paste can contain a disallowed character. Keep it editable in a
// recovery copy, but never relax the commit/export validator.
export function isGuideDraft(value:unknown):value is Guide {
  return validGuide(value,true);
}

export function moveStop(guide:Guide,index:number,direction:-1|1):Guide {
  const target=index+direction;
  const stops=guide.stops.slice();
  const from=stops[index],to=stops[target];
  if (!from || !to) return guide;
  stops[index]=to;
  stops[target]=from;
  return {...guide,stops};
}

// A reading copy excludes all private cues, translator notes and the other language.
// Missing passages keep their place: silently substituting another language hides gaps.
export function readingCopy(guide:Guide,lang:GuideLanguage) {
  const lines=guide.stops.map(stop=>stop[lang].trim());
  const words=lines.reduce((count,line)=>count+(line ? line.split(/\s+/u).length : 0),0);
  return {lines,words,missing:lines.filter(line=>!line).length};
}

export const defaultReadingPace=120;
// Estimate for a continuous reading, excluding pauses and editorial notes.
export function readingSeconds(guide:Guide,lang:GuideLanguage,pace=defaultReadingPace) {
  if (!Number.isFinite(pace) || pace<=0) throw new RangeError('Invalid reading pace');
  return Math.ceil(readingCopy(guide,lang).words*60/pace);
}
