import test from 'node:test';
import assert from 'node:assert/strict';
import {compileSpatialProgram,decodeSpatialProgram,createSpatialProgram,logicSample} from '../packages/workspace/src/spatial-logic.ts';
const compile=(program)=>{const c=compileSpatialProgram(program);assert.deepEqual(c.diagnostics,[]);return c.createRuntime()};
for(const language of ['ST','IL','LD','FBD','SFC','GATES'])test(language+' uses input and drives actual output',(t)=>{
 const r=compile(logicSample(language,'SENSE','BELT'));
 assert.equal(r.step({SENSE:false}).BELT,false);
 assert.equal(r.step({SENSE:true}).BELT,true);
 assert.equal(r.step({SENSE:false}).BELT,language==='SFC');
});
const p=(language,text)=>({language,text,nodes:[],edges:[]});
test('ST multiassignment, precedence, uppercase, numeric coercion denied and source location',()=>{
 const r=compile(p('ST','(* valid *)\\nQ := false OR True AND NOT sensor; MOTOR := Q XOR F;'.replace('\\n','\n')));
 assert.deepEqual(r.step({F:false,SENSOR:false}),{Q:true,MOTOR:true});
 assert.deepEqual(r.step({F:true,SENSOR:true}),{Q:false,MOTOR:true});
 assert.equal(r.step({SENSOR:1}).Q,true);
 const bad=compileSpatialProgram(p('ST','OK := TRUE;\nMOTOR := @bad;'));
 assert.equal(bad.diagnostics[0].line,2);assert.equal(bad.diagnostics[0].column,10);
 assert.deepEqual({...bad.createRuntime().step({SENSOR:true})},{});
});
test('IL accumulator, constants and rejected external calls',()=>{
 const r=compile(p('IL','LDN SENSOR\nAND TRUE\nXOR OTHER\nST MOTOR'));
 assert.equal(r.step({SENSOR:false,OTHER:false}).MOTOR,true);
 assert.equal(r.step({SENSOR:true,OTHER:true}).MOTOR,true);
 for(const invalid of ['JMP H','CAL SOME','NOT','LD SENSOR\nST TRUE'])assert.notEqual(compileSpatialProgram(p('IL',invalid)).diagnostics.length,0);
});
const n=(id,kind,options={})=>({id,kind,x:0,y:0,...options});
const e=(from,to,port=0)=>({from,to,port});
const gate=(kind,preset)=>({language:'GATES',text:'',nodes:[n('a','INPUT',{name:'A'}),n('b','INPUT',{name:'B'}),n('x',kind,preset?{preset}:{}),n('y','OUTPUT',{name:'Y'})],edges:[e('a','x'),...(kind==='NOT'||kind==='TON'?[]:[e('b','x',1)]),e('x','y')]});
test('all 7 gate truth tables',()=>{
 const truth={AND:'0001',OR:'0111',NOT:'1100',NAND:'1110',NOR:'1000',XOR:'0110',XNOR:'1001'};
 for(const [kind,expected] of Object.entries(truth)){
  const r=compile(gate(kind));
  assert.equal([{}, {B:true},{A:true},{A:true,B:true}].map(x=>+r.step(x).Y).join(''),expected,kind);
 }
});
test('D flip-flop edge sampling with one-tick output; TIMER resets; COUNTER has rising edges and reset priority',()=>{
 const d=compile(gate('DFF'));
 assert.deepEqual([{A:true},{A:true,B:true},{B:true},{},{B:true},{}].map(x=>d.step(x).Y),[false,false,true,true,true,false]);
 const timer=compile(gate('TON',2));
 assert.deepEqual([{A:true},{A:true},{},{A:true},{A:true}].map(x=>timer.step(x).Y),[false,true,false,false,true]);
 const c=compile(gate('CTU',2));
 assert.deepEqual([{A:true},{A:true},{},{A:true},{B:true},{A:true}].map(x=>c.step(x).Y),[false,false,false,true,false,false]);
});
test('LD parallel contacts, normal and inverted, with a virtual coil',()=>{
 const x={language:'LD',text:'',nodes:[n('source','TRUE'),n('a','CONTACT',{name:'A'}),n('b','NC',{name:'B'}),n('x','OR'),n('y','OUTPUT',{name:'Y'})],edges:[e('source','a'),e('source','b'),e('a','x'),e('b','x',1),e('x','y')]};
 const r=compile(x);assert.deepEqual([{},{B:true},{A:true,B:true}].map(s=>r.step(s).Y),[true,false,true]);
});
test('SFC follows at most one condition per scan and resets on new runtime',()=>{
 const x={language:'SFC',text:'',nodes:[n('a','INITIAL'),n('b','TRANSITION',{name:'SENSOR'}),n('c','STEP',{name:'MOTOR'}),n('d','TRANSITION',{name:'STOP'}),n('f','STEP',{name:'DONE'})],edges:[e('a','b'),e('b','c'),e('c','d'),e('d','f')]};
 const r=compile(x);assert.deepEqual(r.step({SENSOR:true,STOP:true}),{MOTOR:true,DONE:false});
 assert.deepEqual(r.step({SENSOR:true,STOP:true}),{MOTOR:false,DONE:true});
 assert.deepEqual(compile(x).step({}),{MOTOR:false,DONE:false});
});
test('sample and rehydrated optional metadata are strict JSON with no own undefined keys',()=>{
 for(const language of ['ST','IL','LD','FBD','SFC','GATES']){
  const value=logicSample(language), roundtrip=JSON.parse(JSON.stringify(value));
  assert.deepEqual(value,roundtrip,language);
  assert.deepEqual(decodeSpatialProgram(roundtrip),roundtrip,language);
 }
});
test('schema and graph reject oversized shapes, ownership of ports, cyclic graph, orphan node IDs; draft is preserved on decode',()=>{
 const initial=createSpatialProgram();assert.equal(compile(initial).step({SENSOR:true}).MOTOR,false);
 for(const x of [null,{...initial,text:'x'.repeat(8193)},{...initial,nodes:[n('a','BAD')]},{...initial,edges:[e('a','b')]},{...initial,nodes:[n('a','NOT',{x:Infinity})]}])assert.throws(()=>decodeSpatialProgram(x));
 const x=gate('NOT');x.edges=[e('x','x'),e('x','y')];assert.match(compileSpatialProgram(x).diagnostics[0].message,/cycle/);
 const broken=gate('OR');broken.edges.push(e('b','x'));assert.match(compileSpatialProgram(broken).diagnostics[0].message,/port/);
 const badDraft=p('ST','MOTOR := ;');assert.deepEqual(decodeSpatialProgram(JSON.parse(JSON.stringify(badDraft))),badDraft);
});


test('persistent text samplers self-hold and reset, keeping internal memory off scene outputs',()=>{
 const st=compile(p('ST','M_HOLD := (START OR M_HOLD) AND NOT BACK; MOTOR := M_HOLD; LAMP := NOT MOTOR;'));
 const il=compile(p('IL','LD START\nOR M_HOLD\nANDN BACK\nST M_HOLD\nST MOTOR\nNOT\nST LAMP'));
 for(const r of [st,il]){
  assert.deepEqual(r.step({}),{MOTOR:false,LAMP:true});
  assert.deepEqual(r.step({START:true}),{MOTOR:true,LAMP:false});
  assert.deepEqual(r.step({}),{MOTOR:true,LAMP:false});
  assert.equal(r.signals.M_HOLD,true);
  assert.deepEqual(r.step({BACK:true}),{MOTOR:false,LAMP:true});
 }
});
test('SFC returns to initial and reset-dominant SR keeps a virtual latched state',()=>{
 const x={language:'SFC',text:'',nodes:[n('a','INITIAL'),n('b','TRANSITION',{name:'START'}),n('c','STEP',{name:'MOTOR'}),n('d','TRANSITION',{name:'BACK'})],edges:[e('a','b'),e('b','c'),e('c','d'),e('d','a')]};
 const r=compile(x);
 assert.deepEqual([{}, {START:true},{},{BACK:true},{}].map(s=>r.step(s).MOTOR),[false,true,true,false,false]);
 const latch=compile(gate('SR'));
 assert.deepEqual([{}, {A:true},{},{A:true,B:true},{}].map(s=>latch.step(s).Y),[false,true,true,false,false]);
});
test('versioned components copy full inert topology, survive serialization, and reject partial boundaries',async()=>{
 const {captureLogicComponent,decodeLogicComponent,insertLogicComponent,logicTruth}=await import('../packages/workspace/src/spatial-logic.ts');
 const graph=gate('NAND');
 assert.deepEqual(logicTruth('NAND').map(x=>Number(x[2])),[1,1,1,0]);
 assert.throws(()=>captureLogicComponent(graph,['x','y'],'incomplete','c1'),/COMPONENT_BOUNDARY/);
 const capture=captureLogicComponent(graph,graph.nodes.map(n=>n.id),'AND inverse','c1');
 const stored=decodeLogicComponent(JSON.parse(JSON.stringify(capture)));
 const inserted=insertLogicComponent(p('GATES',''),stored,{x:120,y:90});
 assert.equal(inserted.groups[0].members.length,4);assert.equal(inserted.nodes[0].x,120);
 assert.equal(compile(inserted).step({A:true,B:true}).Y,false);
 assert.deepEqual(decodeSpatialProgram(JSON.parse(JSON.stringify(inserted))),inserted);
 assert.throws(()=>decodeSpatialProgram({...inserted,groups:[inserted.groups[0],{...inserted.groups[0],id:'duplicate'}]}));
 assert.throws(()=>decodeLogicComponent({...capture,schema:2}));
});
