import {readInquiryPair} from './learning-inquiry.mjs';
import { checkBoundaryRule,readBoundaryResult } from "./learning-code.mjs";
import {evaluateLessonQuantity} from './learning-units.mjs';
import {lessonProvenance} from './learning-provenance.mjs';
import {learningPointReference,learningReferenceLimit,readLearningReferences} from './learning-reference.mjs';
import {photometryOutcome,readLearningEvidence} from "./learning-evidence.mjs";
import {labTracks,readLabTrackReport,reportLimit,trackStatus} from './learning-lab-tracks.mjs';

// Platform-agnostic learning state for BAĞYT. No DOM, telemetry, or network.
export const MODES = Object.freeze(['simple', 'advanced']);
export const locales = Object.freeze(['ru', 'kk']);
export const message = (ru, kk) => Object.freeze({ ru, kk });
export const textFor = (value, locale) => value[locale === 'kk' ? 'kk' : 'ru'];

const tokens = (value) => value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
export function evaluate(task, response, practice = undefined) {
  const answer = typeof response === 'string' ? response.trim().slice(0, 4000) : '';
  if (task.kind === 'practice') {
    if(task.target==='saved-photometry')return 'incomplete'; // Only the explicit, validated submission command can attach committed evidence.
    const matches = practice && practice.target === task.target && practice.result === task.expected;
    return matches ? 'correct' : practice?.target === task.target ? 'incorrect' : 'incomplete';
  }
  if (!answer) return 'incomplete';
  if (task.kind === 'rule') return checkBoundaryRule(response).status;
  if (task.kind === 'multiple' || task.kind === 'match') {
    let values;try { values=JSON.parse(answer); } catch { return 'format'; }
    if(!Array.isArray(values)||values.length>8) return 'format';
    if(task.kind==='match'){
      if(values.length!==task.pairs.length||values.some(v=>v==='')) return 'incomplete';
      if(values.some(v=>!task.options.some(o=>o.id===v)))return 'format';
      return task.pairs.every((pair,i)=>pair.expected===values[i])?'correct':'incorrect';
    }
    if(!values.length)return 'incomplete';
    if(new Set(values).size!==values.length||values.some(v=>!task.options.some(o=>o.id===v)))return 'format';
    return values.length===task.expected.length&&task.expected.every(v=>values.includes(v))?'correct':'incorrect';
  }
  if (task.kind === 'choice') return task.options.some(({ id }) => id === answer) ? (answer === task.expected ? 'correct' : 'incorrect') : 'format';
  if(task.kind==='numeric')return evaluateLessonQuantity(task,answer);
  // Open writing isn't a string-match quiz. Offer a formative checklist and
  // allow the learner to self-assess; never represent this as AI grading.
  if (task.kind === 'open') return tokens(answer).length >= 4 ? 'review' : 'expand';
  return 'format';
}

/** Names the likely slip behind a wrong answer; falls back to the general hint of the task. */
export function mistakeHint(task, response) {
  const answer=typeof response==='string'?response.trim():'';
  if(task.kind==='choice')return task.options.find(o=>o.id===answer)?.why??task.hint;
  if(task.kind==='numeric')return task.traps?.find(t=>evaluateLessonQuantity({...task,expected:t.value,tolerance:Math.min(task.tolerance,Math.abs(t.value)*.02)},answer)==='correct')?.hint??task.hint;
  return task.hint;
}

/** The task on screen as the tutor may see it: the learner's own words, never the expected answer. */
export function learnerWork(task, record, value, locale) {
  const show = raw => {
    if(task.kind==='choice')return textFor(task.options.find(o=>o.id===raw)?.label??message('',''),locale);
    if(task.kind!=='multiple'&&task.kind!=='match')return raw;
    let ids;try{ids=JSON.parse(raw);}catch{return '';}
    if(!Array.isArray(ids))return '';
    const name=id=>{const o=task.options.find(row=>row.id===id);return o?textFor(o.label,locale):'—';};
    return task.kind==='match'?task.pairs.map((pair,i)=>textFor(pair.label,locale)+' → '+name(ids[i])).join('; '):ids.map(name).join('; ');
  };
  const attempts=record?.attempts??[],last=attempts.at(-1),checked=last&&last.value===value?last.status:null;
  const status=!value.trim()?'empty':checked===null?'draft':checked==='reflected'?'correct':['correct','incorrect','review'].includes(checked)?checked:'format';
  const earlier=[...new Set(attempts.filter(a=>a.status==='incorrect'&&a.value!==value).map(a=>show(a.value)))].slice(-3);
  return {task:textFor(task.prompt,locale),answer:show(value),status,tries:attempts.length,earlier,
    ...(status==='incorrect'?{slip:textFor(mistakeHint(task,value),locale)}:{})};
}

export const learningKey = 'bagyt.learning.progress.v1';
const pointToken=/^(?:theory|video|observe|project|(?:step|task):[a-z][a-z0-9-]{0,45})$/;
const pointText=value=>typeof value==='string'&&pointToken.test(value);
export function knownLearningPoint(lesson, point) {
  if(!lesson||!pointText(point))return false;
  if(point==='theory'||point==='observe')return true;
  if(point==='video')return Boolean(lesson.video);
  if(point==='project')return Boolean(lesson.studio||lesson.projectLink);
  if(point.startsWith('step:'))return Boolean(lesson.steps?.some(step=>step.id===point.slice(5)));
  return lesson.tasks.some(task=>task.id===point.slice(5));
}
export function learningPosition(lesson,snapshot) {
  const point=snapshot.lessons[lesson.id]?.position;
  return pointText(point)?{point,available:knownLearningPoint(lesson,point)}:null;
}
const empty = () => ({ version: 1, lastLesson: null, lessons: {} });
export function createLearningStore(storage, catalog) {
  const known = new Map(catalog.flatMap(c => c.modules.flatMap(m => m.lessons)).map(l => [l.id, l]));
  const validStatuses = ['correct','incorrect','format','unit','range','unavailable','review','expand','incomplete','reflected'];
  const safeText = (x) => typeof x === 'string' ? x.slice(0, 4000) : '';
  let persistenceFailed = false;
  function read() {
    try {
      const raw = storage.getItem(learningKey);
      if (raw === null || raw === undefined) return {raw:null,state:empty(),opaque:empty()};
      if(typeof raw!=='string'||raw.length>16*1024*1024)return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || typeof data.lessons !== 'object' || data.lessons === null || Array.isArray(data.lessons)) return null;
      const clean = empty();
      if (known.has(data.lastLesson)) clean.lastLesson = data.lastLesson;
      for (const [id, lesson] of known) {
        if (!Object.hasOwn(data.lessons, id)) continue;
        const old = data.lessons[id];
        if (!old || typeof old !== 'object' || typeof old.tasks !== 'object' || old.tasks === null) continue;
        const references=readLearningReferences(old.references,id);
        clean.lessons[id] = {tasks:{},...(pointText(old.position)?{position:old.position}:{}),...(references?{references}:{})};
        for (const task of lesson.tasks) {
          if (!Object.hasOwn(old.tasks, task.id)) continue;
          const t = old.tasks[task.id];
          if (!t || typeof t !== 'object') continue;
          const attempts=Array.isArray(t.attempts)?t.attempts.slice(-20).filter(a=>a&&validStatuses.includes(a.status)).flatMap(a=>{
            if(task.target!=='saved-photometry'){
              const rule=task.kind==='rule'?readBoundaryResult(a.rule):null;
              return [{value:safeText(a.value),status:a.status,...(rule?.status===a.status?{rule}:{})}];
            }
            const evidence=readLearningEvidence(a.evidence);
            if(!evidence)return []; // Opaque saved metadata is not accepted as a checked attempt.
            return [{value:'',status:photometryOutcome(evidence)==='controlled'?'correct':'incorrect',evidence}];
          }):[];
          clean.lessons[id].tasks[task.id] = {draft:safeText(t.draft),attempts};
        }
      }
      return {raw,state:clean,opaque:data};
    } catch { return null; }
  }
  const initial = read();
  let state = initial?.state ?? empty();
  let observed = initial?.raw;
  let opaque = initial?.opaque ?? empty();
  let pending = false;
  const changedTasks=new Map();
  const changedReferences=new Set();
  persistenceFailed = initial === null;
  // Ordinary navigation from an older tab must not publish its old snapshot
  // over completed work in another. When a failed write left edits in memory,
  // only retry against the same stored baseline, never over a newer version.
  function refresh() {
    const current = read();
    if (!current) return false;
    if (pending) return observed === current.raw;
    observed = current.raw;
    opaque = current.opaque;
    state = current.state;
    return true;
  }
  function save(allowed,comparison=null) {
    pending = true;
    if (!allowed) { persistenceFailed = true; return; }
    try {
      // A missing course or task can be temporary. Do not erase its saved
      // progress just because the current catalogue does not recognize it.
      const lessons={...opaque.lessons};
      for(const [id,entry] of Object.entries(state.lessons)){
        const previous=Object.hasOwn(lessons,id)?lessons[id]:null;
        const tasks={...previous?.tasks};
        for(const task of changedTasks.get(id)??[])tasks[task]=entry.tasks[task];
        lessons[id]={...previous,tasks,...(entry.position?{position:entry.position}:{}),
          ...(comparison?.id===id?{comparison:comparison.pair}:{}),
          ...(changedReferences.has(id)?{references:entry.references}:{})};
      }
      const keepLast=state.lastLesson??opaque.lastLesson??null;
      const raw=JSON.stringify({...opaque,...state,lastLesson:keepLast,lessons});
      storage.setItem(learningKey,raw);
      // savedInquiry reads the last committed record before the next refresh.
      if(comparison)opaque.lessons[comparison.id]={...opaque.lessons[comparison.id],comparison:comparison.pair};
      observed=raw; pending=false; persistenceFailed=false;changedTasks.clear();changedReferences.clear();
    } catch { persistenceFailed = true; }
  }
  function visit(id) {
    if (!known.has(id)) return false;
    const allowed=refresh();
    if(allowed&&!pending&&state.lastLesson===id)return true;
    state.lastLesson = id; save(allowed); return true;
  }
  function stateFor(id, taskId) {
    const lesson = known.get(id);
    const task = lesson?.tasks.find(t => t.id === taskId);
    if (!task) throw new RangeError('Unknown lesson task');
    const entry = state.lessons[id] ??= { tasks: {} };
    return [task, entry.tasks[taskId] ??= { draft: '', attempts: [] }];
  }
  function touchTask(id,task) {
    const changed=changedTasks.get(id)??new Set();
    changed.add(task);changedTasks.set(id,changed);
  }
  function setStep(id, point) {
    state.lastLesson=id;
    (state.lessons[id]??={tasks:{}}).position=point;
  }
  function rememberStep(id,point) {
    if(!knownLearningPoint(known.get(id),point))return false;
    const allowed=refresh();
    if(allowed&&!pending&&state.lastLesson===id&&state.lessons[id]?.position===point)return true;
    setStep(id,point);save(allowed);return !persistenceFailed;
  }
  function savedInquiry(id){
    const row=opaque.lessons?.[id];
    if(!Object.hasOwn(row??{},'comparison'))return null;
    return readInquiryPair(known.get(id),row.comparison)??'unsupported';
  }
  function saveInquiry(id,raw,expected){
    const pair=readInquiryPair(known.get(id),raw);
    if(!pair)return 'unavailable';
    if(!refresh()){persistenceFailed=true;return 'storage';}
    const previous=savedInquiry(id);
    if(previous==='unsupported')return 'unsupported';
    if(JSON.stringify(previous)!==JSON.stringify(expected))return 'changed';
    const prior=state.lessons[id]?.position,last=state.lastLesson,wasPending=pending;
    setStep(id,'step:'+pair.step);
    save(true,{id,pair});
    if(!persistenceFailed)return 'saved';
    if(prior)state.lessons[id].position=prior;else delete state.lessons[id].position;
    state.lastLesson=last;pending=wasPending;
    return 'storage';
  }
  function savedReferences(id){
    const current=state.lessons[id]?.references,prior=opaque.lessons?.[id];
    if(current)return readLearningReferences(current,id)??'unsupported';
    if(!Object.hasOwn(prior??{},'references'))return [];
    return readLearningReferences(prior.references,id)??'unsupported';
  }
  function pinReference(id,point){
    const reference=learningPointReference(known.get(id),point);
    if(!reference)return 'unavailable';
    const allowed=refresh(),prior=savedReferences(id);
    if(prior==='unsupported')return 'unsupported';
    if(!allowed){persistenceFailed=true;return 'storage';}
    if(prior.some(row=>JSON.stringify(row)===JSON.stringify(reference)))return rememberStep(id,point)?'pinned':'storage';
    if(prior.length>=learningReferenceLimit)return 'full';
    const beforePosition=state.lessons[id]?.position,beforeLast=state.lastLesson,wasPending=pending;
    setStep(id,point);
    state.lessons[id].references=[...prior,reference];
    changedReferences.add(id);save(true);
    if(!persistenceFailed)return 'pinned';
    const entry=state.lessons[id];
    if(prior.length)entry.references=prior;else delete entry.references;
    if(beforePosition)entry.position=beforePosition;else delete entry.position;
    state.lastLesson=beforeLast;pending=wasPending;changedReferences.delete(id);return 'storage';
  }
  function draft(id, taskId, value) {
    const allowed=refresh(), [,response]=stateFor(id,taskId);
    response.draft=safeText(value);touchTask(id,taskId);setStep(id,'task:'+taskId);save(allowed);
  }
  function attempt(id, taskId, value, evidence, checkedRule=undefined) {
    const allowed=refresh();
    const [task, s] = stateFor(id, taskId);
    if(task.kind==='numeric'&&lessonProvenance(known.get(id)).missingDataSource)return 'unavailable';
    const rule=task.kind==='rule'&&checkedRule!==undefined?readBoundaryResult(checkedRule):null;
    if(checkedRule!==undefined&&!rule)return 'incomplete';
    const response=safeText(value);
    const status=rule?.status??evaluate(task,response,evidence);
    if(status==='limit'||status==='unavailable')return status;
    s.draft=response;touchTask(id,taskId);setStep(id,'task:'+taskId);
    if(status!=='incomplete')s.attempts=[...s.attempts.slice(-19),{value:s.draft,status,...(rule?{rule}:{})}];
    save(allowed);return status;
  }
  function reflect(id, taskId) {
    const allowed=refresh();
    const [task, s] = stateFor(id, taskId);
    const last = s.attempts.at(-1);
    if (task.kind !== 'open' || last?.status !== 'review' || last.value !== s.draft) return false;
    s.attempts = [...s.attempts.slice(-19), {value:s.draft,status:'reflected'}];
    touchTask(id,taskId);setStep(id,'task:'+taskId);save(allowed);return true;
  }
  function submitSavedExperiment(id,taskId,selected){
    const task=known.get(id)?.tasks.find(t=>t.id===taskId);
    const evidence=readLearningEvidence(selected);
    if(task?.target!=='saved-photometry'||!evidence)return null;
    const allowed=refresh();
    if(!allowed){persistenceFailed=true;return null;}
    const previousLast=state.lastLesson,previousPosition=state.lessons[id]?.position,wasPending=pending;
    const alreadyDirty=changedTasks.get(id)?.has(taskId);
    const [,s]=stateFor(id,taskId),before=s.attempts;
    const status=photometryOutcome(evidence)==='controlled'?'correct':'incorrect';
    s.attempts=[...before.slice(-19),{value:'',status,evidence}];
    touchTask(id,taskId);setStep(id,'task:'+taskId);save(allowed);
    if(!persistenceFailed)return status;
    s.attempts=before;state.lastLesson=previousLast;pending=wasPending;
    if(previousPosition)state.lessons[id].position=previousPosition;else delete state.lessons[id].position;
    if(!alreadyDirty)changedTasks.get(id)?.delete(taskId);
    return null;
  }
  function labReports(id) {
    if(!Object.hasOwn(labTracks,id))return 'unsupported';
    const tracks=opaque.labReports;
    if(tracks===undefined)return [];
    if(!tracks||typeof tracks!=='object'||Array.isArray(tracks))return 'unsupported';
    if(!Object.hasOwn(tracks,id))return [];
    const rows=tracks[id];
    if(!Array.isArray(rows)||rows.length>reportLimit)return 'unsupported';
    const checked=rows.map(row=>readLabTrackReport(row,id));
    return checked.every(Boolean)?checked:'unsupported';
  }
  function saveLabReport(id,input) {
    if(!refresh()){persistenceFailed=true;return 'storage';}
    if(!trackStatus(id,catalog,state)?.ready)return 'prerequisites';
    const report=readLabTrackReport(input,id);
    if(!report)return 'missing-report';
    const rows=labReports(id);
    if(rows==='unsupported')return 'unsupported';
    if(rows.some(row=>row.slot===report.slot&&row.project===report.project&&row.revision===report.revision))return 'already';
    if(rows.length>=reportLimit)return 'full';
    const before=opaque,wasPending=pending;
    opaque={...opaque,labReports:{...opaque.labReports,[id]:[...rows,report]}};
    save(true);
    if(!persistenceFailed)return 'saved';
    opaque=before;pending=wasPending;
    return 'storage';
  }
  function summary(id) {
    const lesson = known.get(id);
    if (!lesson) return null;
    const tasks = state.lessons[id]?.tasks ?? {};
    const assessed=lesson.tasks.filter(task=>!task.optional);
    const done = assessed.filter(t => tasks[t.id]?.attempts.some(a => a.status === 'correct' || a.status === 'reflected')).length;
    return { done, total: assessed.length, completed: done === assessed.length };
  }
  return { visit, rememberStep, pinReference, savedReferences, savedInquiry, saveInquiry, draft, attempt, reflect, submitSavedExperiment, labReports, saveLabReport, summary, persistenceFailed: () => persistenceFailed, snapshot: () => structuredClone(state) };
}

export function videoUrls({ youtubeId, start, end }, locale = 'ru') {
  if (!/^[\w-]{11}$/.test(youtubeId) || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) throw new RangeError('Invalid approved clip');
  const u = new URL(`https://www.youtube-nocookie.com/embed/${youtubeId}`);
  u.search = new URLSearchParams({ start: String(start), end: String(end), controls:'1', fs:'1', playsinline:'1', cc_load_policy:'1', rel:'0', hl: locale === 'kk' ? 'kk' : 'ru' }).toString();
  const w = new URL('https://www.youtube.com/watch');
  w.search = new URLSearchParams({ v: youtubeId, t: `${start}s` }).toString();
  return { embed: u.href, watch: w.href };
}
