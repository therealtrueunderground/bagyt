// Build an isolated QA revision of the actual Web app. Only one approved
// curriculum file is substituted; the production checkout is never edited.
import assert from 'node:assert/strict'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve,join,sep} from 'node:path'
import {build} from 'vite'
import {validateCourse} from '../packages/workspace/src/learning-course-schema.mjs'

const [mode,output]=process.argv.slice(2)
assert(['reordered','removed','source-revised','source-removed'].includes(mode)&&output)
const root=resolve('.'),out=resolve(output),cache=resolve('.cache')+sep
assert(out.startsWith(cache))
const source=join(root,'packages/workspace/src/learning-history.json')
const curriculum=JSON.parse(await readFile(source,'utf8'))
const lesson=curriculum.course.modules.flatMap(module=>module.lessons).find(l=>l.id==='history-label')
const original=lesson.steps.find(s=>s.id==='compare-claims')
assert(original&&lesson.tasks.some(t=>t.id==='museum-caption'))
if(mode==='source-revised'){
 const archive=curriculum.sources.find(s=>s.id==='loc-hay')
 assert(archive)
 archive.href='https://www.loc.gov/exhibits/gettysburg-address/exhibition-items.html#obj4'
 archive.title={ru:'Выставочная карточка экземпляра Хэя',kk:'Хэй данасының көрме карточкасы'}
 curriculum.version+=1
}else if(mode==='source-removed'){
 lesson.sourceIds=['loc-exhibition','loc-nicolay']
 original.items[1]={
  source:'loc-nicolay',label:{ru:'Экземпляр Николэя',kk:'Николэй данасы'},
  observed:{ru:'Карточка описывает рукопись Николэя.',kk:'Карточкада Николэй қолжазбасы сипатталған.'},
  limit:{ru:'Описание рукописи не устанавливает точные слова устной речи.',kk:'Қолжазба сипаттамасы ауызша айтылған сөзді дәл белгілемейді.'}
 }
 lesson.tasks=lesson.tasks.filter(t=>t.id!=='source-match')
 curriculum.links=curriculum.links.filter(l=>!(l.from===original.id&&l.to==='loc-hay'))
 curriculum.links.push({type:'step-uses',from:original.id,to:'loc-nicolay'})
 curriculum.version+=2
}else{
const extra={...structuredClone(original),id:'synthetic-second-comparison',
 title:{ru:'Синтетическая карточка проверки учебной версии',kk:'Оқу нұсқасын тексеруге арналған жасанды карточка'}}
lesson.steps=mode==='reordered'?[extra,original]:[extra]
lesson.tasks=mode==='reordered'?[...lesson.tasks].reverse():lesson.tasks.filter(t=>t.id!=='museum-caption')
if(mode==='removed')curriculum.links=curriculum.links.filter(link=>link.from!==original.id&&link.to!==original.id)
curriculum.links.push({type:'lesson-includes',from:lesson.id,to:extra.id},
 ...[...new Set(extra.items.map(item=>item.source))].map(id=>({type:'step-uses',from:extra.id,to:id})))
curriculum.version+=mode==='reordered'?1:2
}
assert.deepEqual(validateCourse(curriculum),[])
let loaded=false
await mkdir(out,{recursive:true,mode:0o700})
await build({root:join(root,'apps/web'),base:'/app/',configFile:join(root,'apps/web/vite.config.ts'),
 plugins:[{name:'bagyt-synthetic-curriculum-revision',enforce:'pre',load(id){
  if(id!==source)return
  loaded=true;return JSON.stringify(curriculum)
 }}],
 build:{outDir:out,emptyOutDir:false}})
assert(loaded)
await writeFile(join(out,'fixture.json'),JSON.stringify({kind:'synthetic acceptance fixture',mode,lesson:lesson.id,version:curriculum.version,
 order:lesson.steps.map(s=>s.id),tasks:lesson.tasks.map(t=>t.id)},null,2)+'\n')
