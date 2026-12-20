import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exactKnowledgeTarget,linkStudioExperiment,readStudioKnowledgeLinks} from '../packages/workspace/src/studio-knowledge-links.ts';
const ref=(kind,id,revision)=>({kind,id,revision});
const fixture=()=>({module:ref('Module','spatial',1),
 components:[ref('Component','fixtureDeck',1),ref('Component','fixtureDeck',1)],
 interest:ref('Interest','interest:robot',1),curriculum:ref('CurriculumLink','motion-workshop',1),
 action:ref('WorkAction','compare-belt-trials',1),skill:ref('Skill','test-one-condition',1)});
const recordId='test-experiment-ref';
test('typed edges are tied to the actual experiment and are an owned snapshot',()=>{
 const input=fixture(),links=linkStudioExperiment(recordId,input);
 assert(links);
 assert.deepEqual(links.edges.map(e=>e.type),['ran-with','observed-component','practised','develops','continued-in','opens-study']);
 assert.equal(links.edges[0].from.id,recordId);
 assert.equal(links.edges[1].to.revision,1);
 input.module.revision=2;input.components[0].id='different';
 assert.equal(links.edges[0].to.revision,1);assert.equal(links.edges[1].to.id,'fixtureDeck');
 assert.equal(Object.isFrozen(links.edges[1].to),true);
 const current=[{id:'fixtureDeck',revision:2,title:'v2'}];
 assert.deepEqual(exactKnowledgeTarget(current,links.edges[1].to),{state:'other-version'});
 assert.deepEqual(exactKnowledgeTarget([],links.edges[1].to),{state:'missing'});
 const old={id:'fixtureDeck',revision:1,title:'v1'};
 assert.deepEqual(exactKnowledgeTarget([...current,old],links.edges[1].to),{state:'ready',entry:old});
 assert.equal(readStudioKnowledgeLinks(links,'different-experiment').state,'invalid');
});
test('legacy and future graphs do not get rewritten; disconnected or misdirected edges cannot resolve',()=>{
 const record=linkStudioExperiment(recordId,fixture());
 assert.equal(readStudioKnowledgeLinks(undefined,recordId).state,'legacy');
 const future={schema:11,opaque:[{name:'later version'}]};
 const before=JSON.stringify(future);
 assert.equal(readStudioKnowledgeLinks(future,recordId).state,'future');assert.equal(JSON.stringify(future),before);
 for(const change of [
  r=>r.edges[1].to.kind='Module',
  r=>r.edges[2].to.revision=2,
  r=>r.edges[5].to.id='another-course',
  r=>r.edges.push(r.edges[0]),
  r=>r.edges=r.edges.filter(e=>e.type!=='ran-with'),
  r=>r.other='unsupported-field',
 ]){
  const edited=structuredClone(record);change(edited);
  assert.equal(readStudioKnowledgeLinks(edited,recordId).state,'invalid');
 }
});
