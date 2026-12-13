import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeProject,encodeProject,newProject,setProjectExtension} from '@bagyt/project-domain';
import {atlasLimits,blankObservation,compareLeaves,initialAtlas,isAtlas,traits} from '../src/nature-model.ts';
import {natureLabels} from '../src/nature-copy.ts';
import {drawLeaf} from '../src/nature-canvas.ts';

const key='nature-atlas-v1';
test('models are explicitly synthetic; a blank observation does not assert a match',()=>{
  const {pages:[a,b]}=initialAtlas();
  assert.equal(a.source,'model');
  assert.equal(b.source,'model');
  assert.equal(blankObservation().source,'own');
  assert.deepEqual(compareLeaves(a,b).map(x=>x.result),['same','different','missing']);
  assert.deepEqual(compareLeaves(blankObservation(),blankObservation()).map(x=>x.result),
    ['missing','missing','missing']);
  a.evidence='Өз сөзім';
  assert.equal(initialAtlas().pages[0].evidence,'');
});

test('exhaustive comparison of all 1,296 pairs: missing dominates; unrelated notes do not alter results',()=>{
  const leaves=[];
  for(const shape of traits.shape) for(const edge of traits.edge) for(const veins of traits.veins) {
    leaves.push(Object.freeze({...blankObservation(),shape,edge,veins}));
  }
  assert.equal(leaves.length,36);
  const totals={same:0,different:0,missing:0};
  for(const a of leaves) for(const b of leaves){
    const rows=compareLeaves(a,b);
    const reverse=compareLeaves({...b,note:'другое заключение',source:'model'},a);
    assert.equal(rows.length,3);
    for(let i=0;i<3;i++){
      const {trait,left,right,result}=rows[i];
      assert.equal(left,a[trait]);assert.equal(right,b[trait]);
      assert.deepEqual(reverse[i],{trait,left:right,right:left,result});
      if([left,right].includes('unknown')) assert.equal(result,'missing');
      if(result==='same') assert.equal(left,right);
      if(result==='different') assert.notEqual(left,right);
      totals[result]++;
    }
  }
  // Per feature, each ordered pair of values occurs (36 / feature arity)^2 times.
  assert.deepEqual(totals,{same:3*81+4*144,different:6*81+4*144,missing:7*81+10*144});
});

test('reject future schema and malformed values; preserve their opaque bytes in project roundtrips',()=>{
  const doc=initialAtlas();
  const own=blankObservation();
  const malformed=[{shape:'circular'},{veins:null},{edge:['smooth']},{source:'import'},
    {evidence:'\ud800'}, {title:'\r'}, {title:'\t'}, {note:'\u0000'}, {note:5},
    {note:'x'.repeat(atlasLimits.note+1)}, {evidence:'x'.repeat(atlasLimits.evidence+1)},
    {title:'x'.repeat(atlasLimits.title+1)},{future:1}];
  for(const patch of malformed) assert.equal(isAtlas({v:1,pages:[{...own,...patch}]}),false);
  for(const bad of [null,undefined,[],{}, {...doc,v:2},{...doc,extra:true},
    {v:1,pages:[]},{v:1,pages:Array(2)},{v:1,pages:Array(atlasLimits.pages+1).fill(own)}]) {
    assert.equal(isAtlas(bad),false);
  }
  const future={...doc,pages:[{...own,future:{message:'не удалять'}}]};
  const bytes=encodeProject(setProjectExtension(newProject('Атлас','atlas-1'),key,future));
  const project=decodeProject(bytes);
  assert.equal(isAtlas(project.extensions[key]),false);
  assert.deepEqual(project.extensions[key],future);
  assert.equal(encodeProject(project),bytes);
});

test('a full-sized atlas fits the project and keeps both evidence, interpretation and sibling records',()=>{
  const doc={v:1,pages:Array.from({length:atlasLimits.pages},(_,i)=>({
    ...blankObservation(),title:String(i).padEnd(atlasLimits.title,'Қ'),shape:'round',
    evidence:'Ж'.repeat(atlasLimits.evidence),note:'🍃'.repeat(atlasLimits.note/2),
  }))};
  assert.ok(isAtlas(doc));
  let project=setProjectExtension(newProject('Атлас','atlas-2'),'other-v2',{msg:'别改'});
  project=setProjectExtension(project,key,doc);
  assert.deepEqual(decodeProject(encodeProject(project)).extensions,project.extensions);
});

test('each recorded category and comparison result is labelled in both languages',()=>{
  for(const t of [natureLabels.ru,natureLabels.kk]) {
    const keys=[...Object.keys(traits),...Object.values(traits).flat(),'same','different','missing'];
    for(const key of keys) assert.ok(t[key]?.trim(),key);
  }
});

// Geometry check only. A mocked drawing surface cannot verify rendering or contrast.
test('all 36 leaf geometries have finite paths and restore their drawing context',()=>{
  const previous=globalThis.Path2D;
  let stack=0,points=0;
  function point(...coords){assert.ok(coords.every(Number.isFinite));points++;}
  globalThis.Path2D=class {
    moveTo=point;lineTo=point;closePath(){}
  };
  const ctx={
    save(){stack++;},restore(){stack--;},setTransform:point,clearRect:point,fillRect:point,
    translate:point,rotate:point,beginPath(){},moveTo:point,lineTo:point,quadraticCurveTo:point,
    createLinearGradient(){return {addColorStop(){}};},stroke(){},fill(){},clip(){},setLineDash(){},
  };
  try {
    for(const shape of traits.shape) for(const edge of traits.edge) for(const veins of traits.veins){
      points=0;
      drawLeaf({width:640,height:520,getContext:()=>ctx},{...blankObservation(),shape,edge,veins});
      assert.equal(stack,0);assert.ok(points>0);
    }
  } finally {
    if(previous===undefined) delete globalThis.Path2D;
    else globalThis.Path2D=previous;
  }
});
