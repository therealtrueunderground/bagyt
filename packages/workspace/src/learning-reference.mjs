import {readLessonCitation} from './learning-provenance.mjs';

const id=x=>typeof x==='string'&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(x)&&x.length<=46;
const point=x=>typeof x==='string'&&x.startsWith('step:')&&id(x.slice(5));
const types=['compare-sources','sample-study','formula','table','sequence','figure','chart'];
const label=x=>x&&typeof x.ru==='string'&&x.ru.trim()&&x.ru.length<=400&&typeof x.kk==='string'&&x.kk.trim()&&x.kk.length<=400;
const localized=x=>({ru:x.ru,kk:x.kk});

/** A citation receipt, not a copy of the source and not authority to launch a link. */
export function readLearningReference(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||value.schema!==1||!id(value.course)||!id(value.lesson)||
   !Number.isInteger(value.edition)||value.edition<1||value.edition>10000||!point(value.point)||!types.includes(value.kind)||
   !Array.isArray(value.links)||!value.links.length||value.links.length>8)return null;
 const seen=new Set(),links=[];
 for(const row of value.links){
  const citation=readLessonCitation(row);
  if(!citation||!id(row.id)||seen.has(row.id)||!label(citation.title)||!label(citation.credit))return null;
  seen.add(row.id);
  links.push({id:row.id,title:localized(citation.title),credit:localized(citation.credit),
   href:citation.href,rights:'link-only'});
 }
 return {schema:1,course:value.course,lesson:value.lesson,edition:value.edition,point:value.point,kind:value.kind,links};
}

export function learningPointReference(lesson,at){
 if(!lesson||!point(at))return null;
 const step=lesson.steps?.find(s=>s.id===at.slice(5));
 if(!step)return null;
 const sources=step.kind==='compare-sources'?step.items.map(s=>s.source):[step.source];
 const links=[...new Set(sources)].map(id=>lesson.sources?.find(source=>source.id===id));
 return readLearningReference({schema:1,course:lesson.editorialCourse,lesson:lesson.id,edition:lesson.editorialVersion,
  point:at,kind:step.kind,links});
}

export function learningReferenceState(lesson,old){
 const reference=readLearningReference(old);
 if(!reference)return {status:'unsupported'};
 const current=learningPointReference(lesson,reference.point);
 if(!current||current.course!==reference.course||current.lesson!==reference.lesson)return {status:'unavailable',reference};
 const removed=reference.links.some(link=>!current.links.some(s=>s.id===link.id));
 return {status:removed?'source-removed':JSON.stringify(current)===JSON.stringify(reference)?'current':'previous',reference,current};
}

export const learningReferenceLimit=12;
export function readLearningReferences(value,lesson){
 if(!Array.isArray(value)||value.length>learningReferenceLimit)return null;
 const refs=value.map(readLearningReference);
 if(refs.some(r=>!r||r.lesson!==lesson)||new Set(refs.map(r=>JSON.stringify(r))).size!==refs.length)return null;
 return refs;
}
