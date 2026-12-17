import {validInquiry} from './learning-inquiry.mjs';
import {learningIllustration,learningMedia} from './learning-material-registry.mjs';
import {numericLessonContract} from './learning-units.mjs';
import {checkFormulaUnits,readFormulaExample} from './learning-formula-model.mjs';
import {lessonProvenance,readLessonCitation} from './learning-provenance.mjs';

/** Local editorial contract. Only known data and links are consumed; no HTML or code. */
export const courseMaxBytes = 256 * 1024;
const ident = x => typeof x==='string' && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(x) && x.length<=46;
const optionId=x=>ident(x)||typeof x==='string'&&/^\d{1,6}$/.test(x);
const txt = x => typeof x==='string' && !!x.trim() && x.length<=4000;
const bn = x => !!x && txt(x.ru) && txt(x.kk);
const arr = (x,min=1,max=64) => Array.isArray(x)&&x.length>=min&&x.length<=max;
const obj = x => !!x && typeof x==='object' && !Array.isArray(x);
const relationships=Object.freeze({
 'course-includes':['Course','Lesson'],'lesson-includes':['Lesson','Step'],'step-uses':['Step','Source'],'lesson-uses':['Lesson','Source'],
 'step-illustrates':['Step','Concept'],'lesson-builds':['Lesson','Skill'],'profession-uses':['Profession','Skill'],
 'source-supports':['Source','HistoricalEvent'],'lesson-investigates':['Lesson','HistoricalEvent']
});
const kinds=new Set([...Object.values(relationships).flat()]);
export function validateCourse(pkg) {
 const errors=[]; const check=(v,p)=>{if(!v)errors.push(p); return v;};
 if(!check(obj(pkg),'package')) return errors;
 if(!check(pkg.schemaVersion===1,'schemaVersion')) return errors;
 check(Number.isInteger(pkg.version)&&pkg.version>0&&pkg.version<=10000,'version');
 check(['draft','in-review','reviewed','withdrawn'].includes(pkg.editorial),'editorial');
 check(bn(pkg.audience)&&bn(pkg.preparation),'audience/preparation');
 check(obj(pkg.rights)&&pkg.rights.embedded==='original'&&bn(pkg.rights.notice),'rights');
 if(!check(obj(pkg.course),'course'))return errors;
 const c=pkg.course;
 check(ident(c.id)&&bn(c.title)&&bn(c.subject),'course.id/title/subject');
 const ids=new Map();
 const add=(id,kind,p)=>{if(check(ident(id)&&!ids.has(id),p+'.id: invalid or duplicate'))ids.set(id,kind);};
 add(c.id,'Course','course');
 const sourceMap=new Map();
 if(check(arr(pkg.sources,0,32),'sources')) for(const item of pkg.sources){
  if(!check(obj(item),'source'))continue;
  add(item.id,'Source','source'); sourceMap.set(item.id,item);
  check(bn(item.title)&&bn(item.credit)&&readLessonCitation(item),'source.title/credit/href/rights');
 }
 if(check(arr(pkg.entities,0,32),'entities')) for(const item of pkg.entities){
  if(!check(obj(item)&&kinds.has(item.kind)&&!['Course','Lesson','Step','Source'].includes(item.kind),'entity.kind'))continue;
  add(item.id,item.kind,'entity');check(bn(item.label),'entity.label');
 }
 const modules=new Set(), requires=[];
 if(check(arr(c.modules,1,24),'modules'))for(const m of c.modules){
  if(!check(obj(m),'module'))continue;
  check(ident(m.id)&&!modules.has(m.id)&&bn(m.name),'module.id/name');modules.add(m.id);
  if(!check(arr(m.lessons,1,32),'lessons'))continue;
  for(const l of m.lessons){
   if(!check(obj(l),'lesson'))continue;
   add(l.id,'Lesson','lesson');requires.push(['course-includes',c.id,l.id]);
   check([l.title,l.why,l.goal,l.question].every(bn)&&arr(l.theory)&&l.theory.every(bn),'lesson.text');
   check(arr(l.sourceIds,0,12)&&new Set(l.sourceIds).size===l.sourceIds.length&&l.sourceIds.every(id=>sourceMap.has(id)),'lesson.sourceIds');
   if(l.studio!==undefined)check(obj(l.studio)&&['intelligence','space'].includes(l.studio.lab)&&l.studio.context===l.id&&
     (l.studio.tool===undefined||(l.studio.lab==='space'&&l.studio.tool==='photometry')),'lesson.studio');
   if(l.practice!==undefined)check(obj(l.practice)&&['learning:reading','atlas:moon','atlas:earth'].includes(l.practice.route)&&bn(l.practice.label),'lesson.practice');
   const linked=id=>Array.isArray(l.sourceIds)&&l.sourceIds.includes(id)&&sourceMap.has(id);
   if(l.media!==undefined){
    const m=obj(l.media)?learningMedia(l.media.id):null;
    if(m?.rights==='original'){
     check(Object.keys(l.media).length===1&&m.video.lesson===l.id&&Array.isArray(l.tasks)&&
       l.tasks.some(task=>task?.id===m.video.task),'lesson.media/original-work');
    }else{
     check(m&&linked(l.media.source)&&sourceMap.get(l.media.source).href===m.source,'lesson.media/source/rights');
     if(m)requires.push(['lesson-uses',l.id,l.media.source]);
    }
   }
   if(l.projectLink!==undefined)check(l.studio===undefined&&obj(l.projectLink)&&['source-trace','fair-route','poster-lab'].includes(l.projectLink.activity)&&
     bn(l.projectLink.label)&&bn(l.projectLink.transfer),'lesson.projectLink');
   if(l.check!==undefined)check(bn(l.check),'lesson.check');
   if(!check(arr(l.steps,0,16),'steps'))continue;
   check(l.steps.filter(s=>s?.inquiry!==undefined).length<=1,'lesson.duplicate-inquiry');
   for(const step of l.steps){
    if(!check(obj(step),'step'))continue;
    add(step.id,'Step','step');requires.push(['lesson-includes',l.id,step.id]);
    check(['compare-sources','sample-study','formula','table','sequence','figure','chart'].includes(step.kind)&&bn(step.title)&&bn(step.prompt),'step.kind/title/prompt');
    if(step.inquiry!==undefined)check(['table','sequence'].includes(step.kind)&&validInquiry(step.inquiry)&&
      (step.inquiry.kind==='notice'||l.dataset?.origin==='classroom'),'step.inquiry');
    if(['table','sequence','figure','chart'].includes(step.kind)){
     check(linked(step.source),'step.material.source');
     if(step.kind==='table')check(arr(step.columns,2,6)&&step.columns.every(bn)&&
       arr(step.rows,1,15)&&step.rows.every(row=>arr(row,step.columns.length,step.columns.length)&&row.every(bn)),'step.table.shape');
     if(step.kind==='sequence')check(arr(step.items,2,10)&&step.items.every(item=>obj(item)&&bn(item.label)&&bn(item.detail)),'step.sequence.shape');
     if(step.kind==='figure'){
      const image=learningIllustration(step.asset);
      check(bn(step.alt)&&image&&image.source===sourceMap.get(step.source)?.href,'step.figure.asset/alt/source/rights');
     }
     if(step.kind==='chart')check(step.inputOrigin==='classroom'&&step.unit==='percent'&&arr(step.points,2,12)&&
       step.points.every(point=>obj(point)&&bn(point.label)&&Number.isFinite(point.value)&&point.value>=0&&point.value<=100),'step.chart.range/unit/origin');
     requires.push(['step-uses',step.id,step.source]);continue;
    }
    if(step.kind==='formula'){
     const e=readFormulaExample(step.example);
     check(txt(step.expression)&&step.expression.length<=140&&!/[<>\p{C}]/u.test(step.expression)&&
       bn(step.calculation)&&arr(step.assumptions,1,6)&&step.assumptions.every(bn),'formula.expression/calculation/assumptions');
     check(arr(step.terms,2,10)&&step.terms.every(term=>obj(term)&&txt(term.symbol)&&term.symbol.length<=40&&
       !/[<>\p{C}]/u.test(term.symbol)&&bn(term.meaning)&&bn(term.unit))&&new Set(step.terms.map(term=>term.symbol)).size===step.terms.length,'formula.terms/units');
     check(Array.isArray(l.sourceIds)&&l.sourceIds.includes(step.source)&&sourceMap.has(step.source),'formula.source');
     check(e&&checkFormulaUnits(e.kind,step.terms)&&step.inputOrigin==='classroom','formula.dimensions/provenance');
     check(e&&l.studio&&(e.kind==='photometry-pair'?l.studio.lab==='space'&&l.studio.tool==='photometry':l.studio.lab==='intelligence'),'formula.example/project');
     requires.push(['step-uses',step.id,step.source]);continue;
    }
    if(step.kind==='sample-study'){
     check(step.inputOrigin==='classroom','step.values-provenance');
     check(arr(step.values,6,24)&&step.values.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000)&&step.values.some(v=>v!==step.values[0]),'step.values');
     check(Array.isArray(l.sourceIds)&&l.sourceIds.includes(step.source)&&sourceMap.has(step.source),'step.source');
     requires.push(['step-uses',step.id,step.source]);continue;
    }
    if(check(arr(step.items,2,8),'step.items')){
     for(const it of step.items){
      if(!check(obj(it),'step.item'))continue;
      check(Array.isArray(l.sourceIds)&&l.sourceIds.includes(it.source)&&sourceMap.has(it.source)&&[it.label,it.observed,it.limit].every(bn),'step.item.reference/text');
      requires.push(['step-uses',step.id,it.source]);
     }
    }
   }
   if(!check(arr(l.tasks,1,16),'tasks'))continue;
   if(l.tasks.some(t=>t?.kind==='numeric')&&Array.isArray(l.sourceIds)&&l.tasks.every(obj)){
    const provenance=lessonProvenance({...l,sources:l.sourceIds.map(id=>sourceMap.get(id))});
    check(!provenance.missingDataSource,'task.numeric.source');
   }
   const taskIds=new Set();
   for(const t of l.tasks){
    if(!check(obj(t),'task'))continue;
    check(ident(t.id)&&!taskIds.has(t.id)&&[t.prompt,t.hint,t.explanation].every(bn),'task.id/text');taskIds.add(t.id);
    if(t.kind==='open')continue;
    if(t.kind==='numeric'){check(numericLessonContract(t),'task.numeric/quantity/unit/tolerance');continue;}
    if(t.kind==='practice'){
     check(t.target==='saved-photometry'&&t.expected==='controlled-distance'&&t.optional===true&&
       l.studio?.lab==='space'&&l.studio?.tool==='photometry'||
       t.target==='atlas:earth'&&t.expected==='cut-and-rotated'&&l.practice?.route===t.target,'task.practice.target');continue;
    }
    if(t.kind==='rule'){check(t.runtime==='integer-comparison-v1','task.rule.runtime');continue;}
    if(!check(['choice','multiple','match'].includes(t.kind),'task.kind'))continue;
    if(!check(arr(t.options,2,8)&&t.options.every(o=>obj(o)&&optionId(o.id)&&bn(o.label))&&new Set(t.options.map(o=>o.id)).size===t.options.length,'task.options'))continue;
    const choices=new Set(t.options.map(o=>o.id));
    if(t.kind==='choice')check(choices.has(t.expected),'task.expected: unknown option');
    if(t.kind==='multiple')check(arr(t.expected,1,8)&&new Set(t.expected).size===t.expected.length&&t.expected.every(id=>choices.has(id)),'task.expected: invalid set');
    if(t.kind==='match')check(arr(t.pairs,2,8)&&t.pairs.every(p=>obj(p)&&ident(p.id)&&bn(p.label)&&choices.has(p.expected))&&new Set(t.pairs.map(p=>p.id)).size===t.pairs.length,'task.pairs');
   }
  }
 }
 const seen=new Set();
 if(check(arr(pkg.links,1,512),'links'))for(const e of pkg.links){
  if(!check(obj(e),'link'))continue;
  const sig=JSON.stringify([e.type,e.from,e.to]),pair=typeof e.type==='string'&&Object.hasOwn(relationships,e.type)?relationships[e.type]:null;
  check(pair&&ids.get(e.from)===pair[0]&&ids.get(e.to)===pair[1]&&!seen.has(sig),'link.type/endpoints/duplicate'); seen.add(sig);
 }
 for(const link of requires)check(seen.has(JSON.stringify(link)),'link.missing:'+link.join('/'));
 return errors;
}
export function parseCourse(text) {
 if(typeof text!=='string'||new TextEncoder().encode(text).length>courseMaxBytes)return {ok:false,errors:['package.size']};
 let data;try{data=JSON.parse(text);}catch{return {ok:false,errors:['package.json']};}
 const errors=validateCourse(data);
 return errors.length?{ok:false,errors}:{ok:true,data};
}
export function attachCourses(legacy, packages) {
 const courseIds=new Set(legacy.map(c=>c.id));
 const lessonIds=new Set(legacy.flatMap(c=>c.modules.flatMap(m=>m.lessons.map(l=>l.id))));
 const courses=[...legacy], rejected=[];
 for(const input of packages){
  const errors=validateCourse(input);
  if(!errors.length){
   const {course}=input, next=course.modules.flatMap(m=>m.lessons);
   if(courseIds.has(course.id)||next.some(l=>lessonIds.has(l.id)))errors.push('catalog.duplicate-id');
   if(input.editorial!=='reviewed')errors.push('catalog.unreviewed');
  }
  if(errors.length){rejected.push({id:input?.course?.id,errors});continue;}
  const pkg=structuredClone(input);
  const sourceMap=new Map(pkg.sources.map(v=>[v.id,v]));
  const course=pkg.course;courseIds.add(course.id);
  const entityMap=new Map(pkg.entities.map(e=>[e.id,e]));
  function related(lesson){
   const ids=new Set(lesson.steps.map(s=>s.id));ids.add(lesson.id);
   const found=new Set(pkg.links.filter(e=>ids.has(e.from)&&entityMap.has(e.to)).map(e=>e.to));
   for(const edge of pkg.links)if(edge.type==='profession-uses'&&found.has(edge.to))found.add(edge.from);
   return [...found].map(id=>entityMap.get(id));
  }
  courses.push({...course,version:pkg.version,editorial:pkg.editorial,audience:pkg.audience,preparation:pkg.preparation,rights:pkg.rights,modules:course.modules.map(m=>({...m,lessons:m.lessons.map(l=>{
   lessonIds.add(l.id);return {...l,editorialCourse:course.id,editorialVersion:pkg.version,related:related(l),sources:l.sourceIds.map(id=>sourceMap.get(id)),
    ...(l.media?{video:learningMedia(l.media.id).video}:{}),
    steps:l.steps.map(s=>{
     if(s.kind==='compare-sources')return {...s,items:s.items.map(i=>({...i,href:sourceMap.get(i.source).href}))};
     const source=sourceMap.get(s.source),resolved={...s,href:source.href,credit:source.credit};
     if(s.kind==='formula')return {...resolved,example:readFormulaExample(s.example)};
     if(s.kind==='figure')return {...resolved,image:learningIllustration(s.asset)};
     return resolved;
    })};
  })}))});
 }
 return {courses:Object.freeze(courses),rejected};
}
export function createCourseIndex(courses) {
 const normalize=x=>x.normalize('NFKC').toLowerCase().replaceAll('ё','е');
 const rows=courses.flatMap(course=>course.modules.flatMap(module=>module.lessons.map(lesson=>{
  const values=[course.subject,course.title,module.name,lesson.title,lesson.why,lesson.goal,lesson.question].filter(Boolean);
  return {course,module,lesson,text:normalize(values.flatMap(v=>[v.ru,v.kk]).join(' '))};
 })));
 return (query,offset=0,limit=8)=>{
  const tokens=normalize(String(query).slice(0,100)).trim().split(/\s+/u).filter(Boolean);
  const found=rows.filter(row=>tokens.every(t=>row.text.includes(t)));
  const start=Math.max(0,Math.floor(Number(offset)||0)),count=Math.min(20,Math.max(1,Math.floor(Number(limit)||8)));
  return {total:found.length,items:found.slice(start,start+count)};
 };
}
