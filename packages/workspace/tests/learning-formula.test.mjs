import {test} from 'node:test'
import assert from 'node:assert/strict'
import photometry from '../src/learning-photometry.json' with {type:'json'}
import statistics from '../src/learning-statistics.json' with {type:'json'}
import {attachCourses,validateCourse} from '../src/learning-course-schema.mjs'
import {readFormulaExample} from '../src/learning-formula-model.mjs'

const mapped=pkg=>{
 const lesson=pkg.course.modules.flatMap(m=>m.lessons).find(l=>l.steps.some(s=>s.kind==='formula'));
 return {lesson,step:lesson.steps.find(s=>s.kind==='formula')};
};
test('two formulas use one owned source and unit contract, matched to their actual model kind',()=>{
 for(const pkg of [photometry,statistics])assert.deepEqual(validateCourse(pkg),[]);
 const {courses,rejected}=attachCourses([],[photometry,statistics]);
 assert.equal(rejected.length,0);
 const [{step:s},{step:m}]=courses.map(course=>mapped({course}));
 assert.equal(s.example.expected,4);assert.equal(m.example.expected,6.375);
 assert.equal(s.href,'https://imagine.gsfc.nasa.gov/educators/lessons/how_far/');
 assert.equal(m.href,'https://www.itl.nist.gov/div898/handbook/eda/section3/eda351.htm');
 assert.ok(m.terms.every(t=>t.unit.ru&&t.unit.kk));assert.ok(s.assumptions.length>0);
 const copy=readFormulaExample(m.example);m.example.values[0]=99;
 assert.equal(copy.values[0],2);
});
test('broken project binding, missing unit/locale, a false calculation and unvalidated actions fail closed',()=>{
 for(const alter of [
  ({step})=>delete step.terms[0].unit,
  ({step})=>delete step.terms[1].meaning.kk,
  ({step})=>step.expression='<script>',
  ({step})=>step.example.expected=16,
  ({step})=>step.example.distanceB=0,
  ({step})=>step.example.address='https://malformed.invalid',
  ({step})=>step.source='unknown-source',
  ({lesson})=>delete lesson.studio,
  ({lesson})=>lesson.studio={lab:'intelligence',context:lesson.id},
 ]){
  const copy=structuredClone(photometry);alter(mapped(copy));assert(validateCourse(copy).length>0);
 }
 const copy=structuredClone(statistics);const {step}=mapped(copy);
 assert.equal(readFormulaExample({...step.example,values:[]}),null);
 assert.equal(readFormulaExample({...step.example,seed:1.25}),null);
 assert.equal(readFormulaExample({...step.example,size:180}),null);
});
