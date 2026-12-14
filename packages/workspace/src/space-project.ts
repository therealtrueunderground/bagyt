import {setProjectExtension,type Project} from '@bagyt/project-domain'
import {emptyDesign,isDesign,type Design} from './space-engineering.ts'
import {isAttempt,MAX_ATTEMPTS,type Attempt} from './space-experiments.ts'
import {isMissionGoal,type MissionGoal} from './space-mission.ts'

export const SPACE_LAB_KEY = 'space-lab-v1'
export const SPACE_JOURNAL_KEY = 'space-journal-v1'
export const MAX_DESIGNS = 8
// Bounded plain text, separate from the authoritative launch hypothesis and
// trace. Even at three UTF-8 bytes per code unit this uses < 150 KiB.
export const JOURNAL_LIMIT = 32
export const JOURNAL_TEXT_LIMIT = 500
export type JournalEntry = {id:string;attemptId:string|null;prediction:string;observation:string;question:string}
export type SpaceOrigin='earth'|'observatory'
export type DesignVersion = {name:string;design:Design}
export type SpaceProject = {
  version:1; design:Design; designs:DesignVersion[]
  attempts:Attempt[]; current:Attempt|null; forecast:number|null; hypothesis:string
  goal?:MissionGoal|null; predictedFuel?:number|null; training?:'orbit'; origin?:SpaceOrigin
}
export function emptySpaceProject():SpaceProject {
  return {version:1,design:emptyDesign(),designs:[],attempts:[],current:null,forecast:null,hypothesis:''}
}
function exact(x:unknown,keys:string[],optional:string[]=[]):x is Record<string,unknown>{
  return !!x&&typeof x==='object'&&!Array.isArray(x)&&keys.every(k=>Object.hasOwn(x,k))&&
    Object.keys(x).every(k=>keys.includes(k)||optional.includes(k))
}
function label(x:unknown,max:number):x is string {
  return typeof x==='string'&&x.length<=max&&!/[\uD800-\uDFFF]/u.test(x)
}
const journalId=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)
export function journalText(x:unknown):x is string {
  return label(x,JOURNAL_TEXT_LIMIT)&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(x)
}
export function isSpaceJournal(x:unknown):x is JournalEntry[] {
  // Deleting an experiment must never erase the learner's writing. Keep the
  // missing ID, show it as unavailable and never resolve by position.
  return Array.isArray(x)&&x.length<=JOURNAL_LIMIT&&Object.keys(x).length===x.length&&
    Object.keys(x).every((k,i)=>k===String(i))&&x.every(e=>
      exact(e,['id','attemptId','prediction','observation','question'])&&journalId(e.id)&&
      (e.attemptId===null||journalId(e.attemptId))&&journalText(e.prediction)&&
      journalText(e.observation)&&journalText(e.question))&&new Set(x.map(e=>e.id)).size===x.length
}
export function addJournalEntry(entries:JournalEntry[],project:SpaceProject):JournalEntry[] {
  if(entries.length>=JOURNAL_LIMIT)return entries
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
  const attemptId=project.current?.id??project.attempts.at(-1)?.id??null
  return [...entries,{id,attemptId,prediction:'',observation:'',question:''}]
}

export function isSpaceProject(x:unknown):x is SpaceProject {
  return exact(x,['version','design','designs','attempts','current','forecast','hypothesis'],['goal','predictedFuel','training','origin'])&&
    x.version===1&&isDesign(x.design)&&Array.isArray(x.designs)&&x.designs.length<=MAX_DESIGNS&&x.designs.every(v=>
      exact(v,['name','design'])&&label(v.name,80)&&v.name.trim()!==''&&isDesign(v.design))&&
    Array.isArray(x.attempts)&&x.attempts.length<=MAX_ATTEMPTS&&x.attempts.every(isAttempt)&&
    new Set(x.attempts.map(a=>a.id)).size===x.attempts.length&&
    (x.current===null||x.attempts.length<MAX_ATTEMPTS&&isAttempt(x.current)&&!x.attempts.some(a=>a.id===(x.current as Attempt).id))&&
    (x.forecast===null||typeof x.forecast==='number'&&Number.isFinite(x.forecast)&&x.forecast>=0&&x.forecast<=1e10)&&label(x.hypothesis,500)&&
    (!Object.hasOwn(x,'goal')||x.goal===null||isMissionGoal(x.goal))&&
    (!Object.hasOwn(x,'predictedFuel')||x.predictedFuel===null||typeof x.predictedFuel==='number'&&x.predictedFuel>=0&&x.predictedFuel<=1e6)&&
    (!Object.hasOwn(x,'training')||x.training==='orbit')&&
    (!Object.hasOwn(x,'origin')||x.origin==='earth'||x.origin==='observatory')
}

export function readSpaceJournal(project:Project):JournalEntry[]|null|undefined {
  const data=project.extensions
  if(!data||!Object.hasOwn(data,SPACE_JOURNAL_KEY))return undefined
  const entries=data[SPACE_JOURNAL_KEY]
  return isSpaceJournal(entries)?entries:null
}

// Both Save and draft recovery must use the live editor snapshot, not the
// last write that failed. Construct a copy only; do not advance the store's
// revision or acknowledge changes until an actual save has committed.
export function prepareSpaceProject(base:Project,value:SpaceProject,entries?:JournalEntry[]):Project|null {
  if(base.v!==2||base.extensions['bagyt-work-kind-v1']!=='lunar'||
    !isSpaceProject(base.extensions[SPACE_LAB_KEY])||!isSpaceProject(value))return null
  if(entries===undefined)return setProjectExtension(base,SPACE_LAB_KEY,value)
  if(!isSpaceJournal(entries)||readSpaceJournal(base)===null)return null
  // A near-limit document can fit as a whole only after the shrinking
  // member is replaced. Both orders affect copies, never a partial write.
  try{return setProjectExtension(setProjectExtension(base,SPACE_JOURNAL_KEY,entries),SPACE_LAB_KEY,value)}
  catch{return setProjectExtension(setProjectExtension(base,SPACE_LAB_KEY,value),SPACE_JOURNAL_KEY,entries)}
}
