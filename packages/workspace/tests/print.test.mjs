import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeProject,encodeProject,newProject,setProjectExtension} from '@bagyt/project-domain';
import {changeTile,closeColors,costs,emptyPrint,isPrint,limits,paper,parseCost,quote,toDraft,toPlan} from '../src/print-model.ts';

test('one setup per alternative, not per copy or on top of the first order',()=>{
  const plan={...emptyPrint(),fixed:601,unit:120,count:10,other:20,budget:2500};
  assert.deepEqual(quote(plan),{copies:10,printing:1200,total:1801,balance:699,perCopyFloor:180,remainder:1});
  assert.deepEqual(quote(plan,'other'),{copies:20,printing:2400,total:3001,balance:-501,perCopyFloor:150,remainder:1});
  assert.equal(quote({...plan,unit:0,count:10000}).total,601);
  assert.equal(quote({...plan,fixed:0,unit:0,budget:0}).balance,0);
});

test('5,000 deterministic orders and boundary order: exact integer totals and allocation',()=>{
  let seed=137;
  const next=max=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%(max+1);};
  const initial=emptyPrint();
  for(let i=0;i<=5000;i++) {
    const plan={...initial,...(i===0?limits:{
      unit:next(limits.unit),fixed:next(limits.fixed),count:1+next(limits.count-1),budget:next(limits.budget)
    })};
    assert.equal(isPrint(plan),true);
    const q=quote(plan);
    const expected=BigInt(plan.fixed)+BigInt(plan.count)*BigInt(plan.unit);
    assert.equal(BigInt(q.total),expected);
    assert.equal(BigInt(q.balance),BigInt(plan.budget)-expected);
    assert.equal(BigInt(q.perCopyFloor),expected/BigInt(plan.count));
    assert.equal(BigInt(q.remainder),expected%BigInt(plan.count));
  }
});

test('empty editing states, non-integers and unsafe amounts cannot become valid orders',()=>{
  const draft=toDraft(emptyPrint());
  for(const k of costs) {
    for(const raw of ['', '  ', '-1', '+2', '1e2', '1.5', '3,00', '0x10', '1 000', '9'.repeat(1000),String(limits[k]+1)]) {
      assert.equal(parseCost(k,raw),null);
      assert.equal(toPlan({...draft,[k]:raw}),null);
    }
    assert.equal(parseCost(k,String(limits[k])),limits[k]);
  }
  assert.equal(parseCost('count','0'),null);
  assert.equal(parseCost('other','0'),null);
  assert.equal(parseCost('unit','0'),0);
  assert.equal(parseCost('fixed','0'),0);
  assert.equal(parseCost('budget','0'),0);
});

test('unsupported, sparse, unknown or malformed fields are never partially accepted',()=>{
  const plan=emptyPrint();
  for(const k of Object.keys(plan)){
    const partial={...plan};delete partial[k];
    assert.equal(isPrint(partial),false);
  }
  const sparse=[...plan.tiles];delete sparse[0];
  for(const patch of [
    {v:2},{more:'future'},{count:0},{count:0.001},{unit:NaN},{fixed:'9'},{budget:Infinity},{other:1.5},
    {title:'Ж'.repeat(43)},{title:'\uD800'},{note:'\u0000'},{note:'x'.repeat(361)},
    {layout:'fold'},{ink:'#eee'},{accent:'red'},{tiles:sparse},{tiles:[]},
    ...[9,-1,null,0.5,'4'].map(x=>({tiles:[x,...plan.tiles.slice(1)]}))
  ]) assert.equal(isPrint({...plan,...patch}),false,JSON.stringify(patch));
  for(const input of [undefined,null,[],1,{},false]) assert.equal(isPrint(input),false);
});

test('painting visits paper and both sets of shapes without mutating the source',()=>{
  const source=Object.freeze(emptyPrint().tiles);
  let tiles=source;
  const seen=new Set();
  for(let i=0;i<9;i++){
    tiles=changeTile(tiles,0);
    assert.deepEqual(tiles.slice(1),source.slice(1));
    seen.add(tiles[0]);
  }
  assert.deepEqual(tiles,source);
  assert.deepEqual([...seen].sort(),[0,1,2,3,4,5,6,7,8]);
  const stamped=changeTile(changeTile(tiles,7,8),11,8);
  assert.equal(stamped[7],8);
  assert.equal(stamped[11],8);
  assert.equal(changeTile(stamped,7,0)[7],0);
  assert.equal(stamped[7],8);
  assert.equal(closeColors('#fff4d9',paper),true);
  assert.equal(closeColors('#FEF8D9',paper),true);
  assert.equal(closeColors('#183e54',paper),false);
  assert.equal(isPrint({...emptyPrint(),ink:paper,accent:paper}),true);
});

test('KK/RU layout, notes and prices survive a real project round trip preserving opaque siblings',()=>{
  const key='print-workshop-v1';
  const plan=toPlan({...toDraft(emptyPrint()),title:'Қиял әлемі • Выпуск 1',note:'Әр досыма бір данадан',
    layout:'top',count:'15',unit:'137',tiles:changeTile(emptyPrint().tiles,7)});
  assert.ok(plan);
  const base=encodeProject(newProject('Журнал','print-1')).slice(0,-1)+',"extensions":{"future":{"n":9007199254740993123}}}';
  const updated=setProjectExtension(decodeProject(base),key,plan);
  const encoded=encodeProject(updated);
  assert.match(encoded,/"future":\{"n":9007199254740993123\}/);
  const loaded=decodeProject(encoded).extensions[key];
  assert.equal(isPrint(loaded),true);
  assert.deepEqual(loaded,plan);
  assert.deepEqual(toPlan(toDraft(loaded)),plan);
  assert.equal(quote(loaded).total,2655);
});
