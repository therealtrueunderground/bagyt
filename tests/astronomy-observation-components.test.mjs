import {test} from 'node:test'
import assert from 'node:assert/strict'
import {emptyAstronomy,isAstronomy,recordAstronomy} from '../packages/workspace/src/astronomy-domain.ts'
import {recordLight,photometryRead} from '../packages/workspace/src/astronomy-photometry-domain.ts'
import {takeSpectrum,finishMission,repeatMission} from '../packages/workspace/src/astronomy-mission-domain.ts'
import {applyObservationConditions,isObservationConditions,observationRegistry,previewLight,previewMoon,previewSpectrum,
 selectedConditions,stockObservations} from '../packages/workspace/src/astronomy-observation-components.ts'

const [moon,photo,spectrum]=stockObservations.map(x=>x.payload)
const component=(payload,name='local-proof',revision=1)=>({payload,origin:{id:name,revision},title:name})
const at='2026-12-17T05:31:00.000Z'
test('real science previews use the saved toy conditions, not a fixed image or physical hardware',()=>{
 assert(stockObservations.every(c=>isObservationConditions(c.payload)))
 const phases=previewMoon(moon.settings)
 assert(Math.abs(phases[0].fraction-.5)<1e-12)
 assert.equal(phases[1].fraction,1)
 assert.equal(previewLight(photo.settings).ratio,4)
 const b=previewSpectrum(spectrum.settings)
 assert.equal(b.length,4)
 assert.deepEqual(b.map(x=>x.source+':'+x.band),['L-17:blue','L-17:red','V-04:blue','V-04:red'])
 assert(b[0].value>b[1].value&&b[2].value<b[3].value)
 assert(b.every(r=>r.exposure===1&&r.error===18))
 const third={sources:['L-17','V-04','S-29'],budget:6};const untouched=structuredClone(third)
 assert.equal(previewSpectrum(third).length,6)
 assert.deepEqual(third,untouched)
 assert.deepEqual(previewSpectrum({...third,sources:[]}),[])
})
test('versions preserve live notes, unrelated tools and archived observations',()=>{
 const empty={...emptyAstronomy(),question:'Какая доля?',prediction:'Половина и полный диск.',conclusion:'Условия различаются.'};
 const live=applyObservationConditions(empty,[component(moon,'our-moon'),component(photo,'our-light',2),component(spectrum,'our-colour')]).next;
 assert.equal(live.question,empty.question);assert.deepEqual(live.moonTemplate,{id:'our-moon',revision:1});
 assert.equal(isAstronomy(live),true);
 const old=recordAstronomy(live,at,'old-moon');
 assert.deepEqual(old.records[0].template,{id:'our-moon',revision:1});
 const light=recordLight({...live.photometry,question:'Что делает фон?',prediction:'Фон меняет отношение.',conclusion:'Без фона 4.'},'old-light',at);
 assert.deepEqual(light.trials[0].template,{id:'our-light',revision:2});
 const m={...live.mission,plan:{...live.mission.plan,goal:'Сравнить цвета макета.',prediction:'Синий сильнее.'}};
 const active=takeSpectrum(takeSpectrum(m,'L-17','blue',1),'L-17','red',1);
 const logged=finishMission({...active,assessment:'L-17',classify:'blue',conclusion:'Полосы различаются.'},at,'old-spectrum');
 assert.deepEqual(logged.history[0].plan.template,{id:'our-colour',revision:1});
 assert.deepEqual(repeatMission(logged,'old-spectrum').plan.template,logged.history[0].plan.template);
 const saved={...old,photometry:light,mission:logged},before=JSON.stringify(saved);
 assert.deepEqual(applyObservationConditions(saved,[component(photo),component(spectrum)]),{issue:'active-spectrum'});
 assert.equal(JSON.stringify(saved),before);
 const updated=applyObservationConditions(saved,[component({...moon,settings:{a:{angle:120,latitude:0},b:{angle:180,latitude:0}}},'our-moon',2)]).next;
 assert.deepEqual(updated.records,old.records);assert.equal(updated.records[0].a.angle,90);
 assert.equal(updated.moonTemplate.revision,2);assert.equal(updated.records[0].template.revision,1);
 assert(isAstronomy(JSON.parse(JSON.stringify(updated))));assert(isAstronomy(empty));
})
test('typed dependency and version conflicts are not silently filled from another template',()=>{
 const def=(id,revision,payload,dependencies=[])=>observationRegistry.define(id,revision,'Условие '+revision,payload,{dependencies});
 const A=def('moon',1,moon),B=def('moon',2,{...moon,settings:{...moon.settings,b:{angle:140,latitude:0}}});
 const child=def('light',1,photo,['moon@1']);
 const collection=[B,child].reduce(observationRegistry.append,observationRegistry.read(null));
 assert.equal(observationRegistry.state(child,collection),'missing');
 const complete=observationRegistry.append(collection,A);
 assert.equal(observationRegistry.state(child,complete),'ready');
 const narrow=observationRegistry.enableRevision(complete,'moon@1',false);
 assert.equal(observationRegistry.state(B,narrow),'ready');
 assert.equal(observationRegistry.state(child,narrow),'missing');
 assert.equal(selectedConditions(emptyAstronomy(),'spectrum'),null);
 assert(!isObservationConditions({kind:'spectrum',settings:{sources:['T-08','unknown'],budget:12}}));
 assert(!isObservationConditions({kind:'moon',settings:{...moon.settings,notes:'not part of the template'}}));
 assert.deepEqual(applyObservationConditions(emptyAstronomy(),[component(moon),component(moon,'other')]),{issue:'duplicate'});
})
