import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTraining,decodeIntelligenceProject,evaluatePlot,evaluateMatrix,newIntelligenceProject,snapshotAttempt,syntheticRows} from '../packages/workspace/src/intelligence-domain.ts'
import {evaluateCircle,lowerBound,insertionTrace,sampleStudy} from '../packages/workspace/src/intelligence-experiments.ts'
import {applyMathComponents,isMathComponent,mathRegistry,selectedMath,stockMath} from '../packages/workspace/src/intelligence-components.ts'

const stock=id=>stockMath.find(p=>p.id===id).payload
const part=(payload,id='unit',revision=1)=>({payload,origin:{id,revision},title:id});
const cube={kind:'function',settings:{formula:'x^3',a:0,b:0,from:-1,to:2,point:2}};
test('component previews and applying use the existing six mathematics algorithms',()=>{
 let p=newIntelligenceProject();
 assert(stockMath.every(p=>isMathComponent(p.payload)));
 const ready=['parabola','matrix-shear','circle-right-angle','sample-threshold','algorithm-first-match','model-regression'];
 const stage=applyMathComponents(p,ready.map(id=>part(stock(id),'stock:'+id)));
 assert.equal(stage.focus,'training');assert.equal(stage.next.data.rows,p.data.rows);
 const n=stage.next;
 assert.equal(evaluatePlot(n.plot).value,9);
 assert.deepEqual(evaluateMatrix(n.matrix),{before:{x:2,y:1},after:{x:3,y:1},determinant:1});
 assert.deepEqual(evaluateCircle(n.circle),{cos:0,sin:1,tan:null,x:0,y:2});
 assert.equal(sampleStudy(n.data.rows.map(r=>r.x),n.study).point,5/8);
 const sorted=insertionTrace(n.data.rows.slice(0,24).map(r=>r[n.algorithm.column])).at(-1).values;
 assert.equal(lowerBound(sorted,n.algorithm.key).index,0);
 const checked=createTraining(n.data);for(let k=0;k<12;k++)checked.step();
 assert.equal(checked.done,true);
 const snapshot=snapshotAttempt(n,checked,'sample-a','2026-12-17T00:02:00.000Z');
 assert.deepEqual(snapshot.componentOrigins,{function:{id:'stock:parabola',revision:1},matrix:{id:'stock:matrix-shear',revision:1},training:{id:'stock:model-regression',revision:1}});
 assert.equal(snapshot.evidence.attachment.parameters.find(p=>p[0]==='epochs')[1],12);
});
test('the saved settings never absorb source arrays, prior experiments or training data',()=>{
 const original=newIntelligenceProject(),matrix=stock('matrix-shear');
 const prepared=createTraining({...original.data,epochs:3});for(let i=0;i<3;i++)prepared.step();
 const older=snapshotAttempt({...original,data:{...original.data,epochs:3}},prepared,'old-record','2026-12-17T00:00:00.000Z');
 const version={...original,attempts:[older]};
 const incoming=structuredClone(matrix),anchor={id:'matrix-own',revision:2};
 const moved=applyMathComponents(version,[{payload:incoming,origin:anchor,title:'Own earlier matrix'}]).next;
 assert.equal(moved.attempts,version.attempts);assert.equal(moved.data,version.data);
 incoming.settings[0]=5;anchor.revision=3;
 assert.equal(moved.matrix[0],1);assert.equal(moved.componentOrigins.matrix.revision,2);
 assert.deepEqual(decodeIntelligenceProject(JSON.parse(JSON.stringify(moved))).attempts,version.attempts);
 const shape=selectedMath(version,'training');
 assert.deepEqual(selectedMath({...version,plot:{...version.plot,integralFrom:undefined,integralTo:undefined}},'function').settings,version.plot);
 assert.deepEqual(Object.keys(shape.settings).sort(),['epochs','kind','rate','seed']);
 assert.deepEqual(decodeIntelligenceProject(JSON.parse(JSON.stringify(original))),original);
});
test('impossible dataset or two settings for one tool are atomic refusals',()=>{
 const source=newIntelligenceProject(),bytes=JSON.stringify(source);
 assert.deepEqual(applyMathComponents(source,[part(stock('matrix-shear')),part(stock('model-three-neurons'))]),{issue:'labels'});
 assert.deepEqual(applyMathComponents(source,[part(cube),part(stock('parabola'))]),{issue:'overlap'});
 assert.equal(JSON.stringify(source),bytes);
 const ok={...source,data:{...source.data,kind:'classification',rows:syntheticRows('classification')}};
 const copy=applyMathComponents(ok,[part(stock('model-three-neurons'))]).next;
 assert.equal(copy.data.architecture,'hidden3');assert.equal(copy.data.rows,ok.data.rows);
 assert.deepEqual(applyMathComponents({...source,data:{...source.data,rows:[]}},[part(stock('model-regression'))]),{issue:'rows'});
 assert(!isMathComponent({kind:'function',settings:{...cube.settings,to:-2}}));
 assert(!isMathComponent({kind:'algorithm',settings:{column:'x',key:1e7}}));
 assert(!isMathComponent({kind:'training',settings:{...stock('model-regression').settings,rows:source.data.rows}}));
 assert(!isMathComponent({kind:'circle',settings:{angle:90,radius:21,unit:'deg'}}));
 assert(isMathComponent({kind:'function',settings:{...cube.settings,formula:'1/x'}})); // genuine singularity is retained
});
test('only the exact portable dependency restores the two editable conditions',()=>{
 const def=(id,rev,payload,dependencies=[])=>mathRegistry.define(id,rev,'Version '+rev,payload,{dependencies});
 const v1=def('function',1,cube),v2=def('function',2,stock('parabola')),matrix=def('matrix',1,stock('matrix-shear'),['function@1']);
 const first=[v2,matrix].reduce(mathRegistry.append,mathRegistry.read(null));
 assert.equal(mathRegistry.state(matrix,first),'missing');
 const next=mathRegistry.append(first,mathRegistry.importFile(mathRegistry.exportFile(v1)));
 assert.equal(mathRegistry.state(matrix,next),'ready');
 const disabled=mathRegistry.enableRevision(next,'function@1',false);
 assert.equal(mathRegistry.state(v2,disabled),'ready');assert.equal(mathRegistry.state(matrix,disabled),'missing');
 assert.deepEqual(disabled.entries.map(mathRegistry.exportFile),next.entries.map(mathRegistry.exportFile));
});
