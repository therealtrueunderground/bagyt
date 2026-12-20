import test from 'node:test';
import assert from 'node:assert/strict';
import {compileSpatialProgram,logicBindingWarnings,logicSample,decodeSpatialProgram,captureLogicComponent,parseLogicComponentJSON} from '../packages/workspace/src/spatial-logic.ts';
const t=(language,text)=>({language,text,nodes:[],edges:[]});
test('ST warnings point to only the unresolved pre-assignment names',()=>{
 const p=t('ST','M_LAST := (BOGUS OR M_LAST);\nLOCAL := M_LAST;\nARM := LOCAL AND SELECT;');
 const w=logicBindingWarnings(p,['SELECT'],['ARM']);
 assert.deepEqual(w.map(({signal,line,column})=>[signal,line,column]),[['BOGUS',1,12]]);
 const r=compileSpatialProgram(p).createRuntime(); assert.equal(r.step({SELECT:true}).ARM,false);assert.equal(r.step({SELECT:true,BOGUS:true}).ARM,true);
});
test('IL unresolved operands are located after the opcode; locals initialized in scan are not flagged',()=>{
 const p=t('IL','LD VIRTUAL\nST PART\nLD PART\nAND LIMIT\nST FLASH');
 assert.deepEqual(logicBindingWarnings(p,['LIMIT'],['FLASH']).map(({signal,line,column})=>[signal,line,column]),[['VIRTUAL',1,4]]);
 assert.equal(compileSpatialProgram(p).createRuntime().step({LIMIT:true}).FLASH,false);
});
test('named SFC keeps label separate from port, unreachable step has diagnostic',()=>{
 const p=logicSample('SFC','DEMAND','GLOW');p.nodes[0].label='Тыныштық';p.nodes[1].label='Сұраныс';
 assert.equal(decodeSpatialProgram(JSON.parse(JSON.stringify(p))).nodes[1].label,'Сұраныс');
 assert.equal(compileSpatialProgram(p).createRuntime().step({DEMAND:true}).GLOW,true);
 p.nodes.push({id:'isolated',kind:'STEP',label:'Жеке',x:200,y:240});
 assert(compileSpatialProgram(p).diagnostics.some(d=>d.node==='isolated'&&d.message==='Unreachable SFC node'));
 assert.deepEqual(logicBindingWarnings(p,[],[]).map(({kind,signal,node})=>[kind,signal,node]),[['input','DEMAND','b'],['output','GLOW','c']]);
});
test('local tools can be JSON-transferred independently without arbitrary code',()=>{
 const p=logicSample('GATES','REQUEST','GLOW');
 const c=captureLogicComponent(p,p.nodes.map(x=>x.id),'Demand lamp','local-lamp');
 assert.deepEqual(parseLogicComponentJSON(JSON.stringify(c)),c);
 assert.throws(()=>parseLogicComponentJSON(JSON.stringify({...c,schema:999})),/Invalid logic component/);
 assert.throws(()=>parseLogicComponentJSON('x'.repeat(32001)),/COMPONENT_SIZE/);
 assert.throws(()=>parseLogicComponentJSON('constructor(1)'),/COMPONENT_JSON/);
});

