import {observationLabel,observationValue} from '../src/studio-observation-labels.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isGeometry,newGeometry,trialOf,carryGeometry} from '../src/geometry-domain.ts'
import {createStudioDocument} from '../src/studio-document-core.ts'
import {isAstronomy,emptyAstronomy,recordAstronomy} from '../src/astronomy-domain.ts'
import {recordLight,emptyPhotometry} from '../src/astronomy-photometry-domain.ts'
import {exampleStation,snapshotStation} from '../src/astronomy-station-domain.ts'
import {exampleMission,finishMission,takeSpectrum} from '../src/astronomy-mission-domain.ts'
import {newIntelligenceProject,createTraining,snapshotAttempt,decodeIntelligenceProject,isIntelligence} from '../src/intelligence-domain.ts'
import {createSpatialProgram} from '../src/spatial-logic.ts'
import {spatialSheet,isSpatialTrials} from '../src/spatial-experiments.ts'
import {chartScale,notebookCSV,notebookJSON,notebookSVG} from '../src/studio-notebook-export.ts'

const at='2026-12-17T01:25:00.000Z',id='record-a',copy=x=>JSON.parse(JSON.stringify(x))
const notes={question:'A или B?',prediction:'Равны',conclusion:'Есть различие'}
const v={...newGeometry(),b:{x:0,y:3}}
const vector=trialOf(v,id,at,notes.prediction,notes.conclusion)
const moon=recordAstronomy({...emptyAstronomy(),...notes},at,id).records[0]
const station=snapshotStation(exampleStation(),'Тень','Сигнал нулевой',at,id).journal[0]
const photo=recordLight({...emptyPhotometry(),...notes},id,at).trials[0]
const proposal=exampleMission(true)
proposal.plan.prediction='Преобладает синий'
const measured=takeSpectrum(takeSpectrum(proposal,'L-17','blue',2),'V-04','red',3)
const mission=finishMission({...measured,conclusion:'Две полосы'},at,id).history[0]
const p=newIntelligenceProject(),training=createTraining(p.data)
while(!training.done)training.step()
const attempt=snapshotAttempt(p,training,id,at)
const spatial={id,recorded:at,model:'cannon-es@0.20.0/bagyt-contact-v1',gravity:9.81,prediction:'Снизится',notes:'Да',
 endTick:12,samples:[[0,0,0,3],[12,0,2,2.8]],tracks:{belt:null,box:'box'},scene:[{id:'box'}],program:createSpatialProgram()}
spatial.evidence=spatialSheet(spatial)
const cases=[
 ['motion-lab',vector,r=>isGeometry({...v,journal:[r]})],
 ['astro-research',moon,r=>isAstronomy({...emptyAstronomy(),records:[r]})],
 ['astro-research',station,r=>isAstronomy({...emptyAstronomy(),station:{...exampleStation(),journal:[r]}})],
 ['astro-research',photo,r=>isAstronomy({...emptyAstronomy(),photometry:{...emptyPhotometry(),trials:[r]}})],
 ['astro-research',mission,r=>isAstronomy({...emptyAstronomy(),mission:{...exampleMission(true),history:[r]}})],
 ['int-research',attempt,r=>isIntelligence({...p,attempts:[r]})],
 ['spatial',spatial,r=>isSpatialTrials([r])],
]

for(const [module,record,valid] of cases)test(module+' / '+record.evidence.model+': own table, old records, mismatched attachments',()=>{
 const e=record.evidence
 assert.equal(e.at,at);assert.equal(e.record,id);assert.equal(e.module,module)
 assert(e.attachment.parameters.length&&e.attachment.results.length)
 assert(valid(copy(record)))
 assert.throws(()=>{e.attachment.results[0][1]=123},TypeError)
 const old=copy(record);delete old.evidence
 const before=JSON.stringify(old);assert(valid(old));assert.equal(JSON.stringify(old),before)
 // Binding is more than a record ID: even records with the same date and ID cannot exchange tables.
 for(const [,other] of cases)if(other!==record)assert(!valid({...record,evidence:other.evidence}))
 for(const bad of [
  null,{},true,{...e,schema:2},{...e,at:'2026-12-17T01:25:00.001Z'},{...e,record:'other'},
  {...e,module:'other'},{...e,model:e.model+'-future'},{...e,extra:'unknown'},
  {...e,attachment:{...e.attachment,file:'external'}},{...e,attachment:{...e.attachment,format:'other'}},
  {...e,attachment:{...e.attachment,parameters:[]}}, {...e,attachment:{...e.attachment,results:new Array(300).fill(['x',0,'m'])}},
 ])assert(!valid({...record,evidence:bad}))
 for(const kind of ['parameters','results'])for(const col of [0,1,2]){
  const changed=copy(record)
  changed.evidence.attachment[kind][0][col]=col===1?Number.MAX_VALUE:'wrong'
  assert(!valid(changed))
 }
 assert(valid(record))
})

test('old and new attempts decode independently, and combining a changed condition with the prior table fails',()=>{
 const old=copy(attempt);delete old.evidence;old.id='old'
 const opened=decodeIntelligenceProject({...p,attempts:[old,attempt]})
 assert(!('evidence' in opened.attempts[0]));assert.deepEqual(opened.attempts[1].evidence,attempt.evidence)
 assert(!isIntelligence({...p,attempts:[{...attempt,data:{...attempt.data,rate:.22}}]}))
 assert(!isGeometry({...v,journal:[{...vector,setup:{...vector.setup,axis:'y'}}]}))
 assert(!isSpatialTrials([spatial,spatial]))
 assert(!isSpatialTrials([{...spatial,samples:[[12,0,2,1.2]]}]))
})

test('record + zero vector + Undo/Redo + a rejected change + cold reopen keep exact results and independent units',()=>{
 const first=copy(vector)
 const work=createStudioDocument({...v,journal:[first]},isGeometry,undefined,carryGeometry)
 const next={...work.value(),a:v.b,calibration:{...v.calibration,unit:'cm',scale:2.5}}
 assert(work.write(next))
 const zero=trialOf(next,'zero',at,'Нет длины','Угол не определён')
 assert.deepEqual(zero.evidence.attachment.results,[['length',0,'cm'],['projection',0,'cm']])
 assert(work.write({...next,journal:[first,zero]},false))
 assert(work.undo());assert(work.undo(true));assert.equal(work.value().journal.length,2)
 assert.throws(()=>work.write({...next,journal:[{...zero,evidence:first.evidence}]}),/invalid/)
 first.evidence.attachment.results[0][1]=999
 assert(work.acknowledge(work.stage()))
 const restored=createStudioDocument(copy(work.snapshot().committed),isGeometry)
 assert.equal(restored.value().journal[0].evidence.attachment.results[0][1],5)
 assert.deepEqual(restored.value().journal[1],zero)
})

const entry={id,at,title:'А & Б <образец>',prediction:'=1+2',conclusion:'«Өлшем», "да"',evidence:vector.evidence,
 details:{notForExport:'DRAFT-PRIVATE'},measures:[{label:'Экран',value:-1,unit:'grid'}],
 series:{origin:'derived',label:'Проекция',xLabel:'Доля',unit:'grid',xUnit:'×',points:[[0,0],[1,-1]]}}
test('selected-only open reports, numeric sign, escaped text and legacy provenance',()=>{
 const json=notebookJSON([entry],'kk'),csv=notebookCSV([entry]),svg=notebookSVG([entry],'ru')
 for(const text of [json,csv,svg]){
  assert(text.includes('motion-lab'));assert(text.includes('cartesian-projection-v2'))
  assert(text.includes(at));assert(!text.includes('DRAFT-PRIVATE'));assert(text.includes('grid'))
 }
 assert.equal(JSON.parse(json).entries.length,1);assert.equal(JSON.parse(json).entries[0].prediction,'=1+2')
 assert(csv.includes('"\u0027=1+2"'));assert(csv.includes('"Экран",-1,"grid"'));assert(csv.includes('"«Өлшем», ""да"""'))
 assert(svg.includes('А &amp; Б &lt;образец&gt;'));assert(svg.includes('Расчёт'));assert(!svg.includes('<образец>'))
 const archived=JSON.parse(notebookJSON([{...entry,evidence:undefined}],'ru')).entries[0]
 assert.equal(archived.model,null);assert.equal(archived.evidence,null)
})
test('one point and flat zero retain a visible position; incomparable axes are refused',()=>{
 const point={...entry,series:{...entry.series,origin:'recorded',points:[[0,0]]}}
 const scale=chartScale([point]),svg=notebookSVG([point],'kk')
 assert.equal(scale.x(0),.5);assert.equal(scale.y(0),.5)
 assert(svg.includes('<circle')&&svg.includes('Жазба')&&!/NaN|Infinity/.test(svg))
 assert.throws(()=>notebookSVG([],'kk'),/incompatible/)
 assert.throws(()=>notebookSVG([entry,{...point,series:{...point.series,unit:'cm'}}],'kk'),/incompatible/)
})

test('technical identifiers remain stable in the files, while labels, binary flags and units are translated',()=>{
 for(const [,record] of cases){
  const data=record.evidence.attachment
  for(const language of ['ru','kk']){
   for(const [key,value,unit] of [...data.parameters,...data.results]){
    const label=observationLabel(key,language),rendered=observationValue(key,value,unit,language)
    assert(!/[a-z]{2,}/.test(label),label)
    assert(!/[a-z]{2,}/.test(rendered),rendered)
   }
  }
 }
 assert.equal(observationLabel('A.luminosity','kk'),'A · Жарқырау қуаты')
 assert.equal(observationLabel('train.loss','ru'),'Обучение · Ошибка')
 assert.equal(observationValue('subtract',1,'0/1','kk'),'Иә')
 assert.equal(observationValue('scale',2.5,'cm/grid','ru'),'2,5 см/кл.')
})
