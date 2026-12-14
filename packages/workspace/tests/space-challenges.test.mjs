import {strict as assert} from 'node:assert'
import test from 'node:test'
import {challenge,checkAnswer,subjectList,subjects,variantCount} from '../src/space-challenges.ts'
import {isTopic} from '../src/space-knowledge-graph.ts'

test('ten space subjects, bilingual self-checks, no duplicate variants or broken routes',()=>{
  assert.deepEqual(subjectList,['maths','physics','geometry','volume','area','measure','gravity','graph','signal','data'])
  for(const id of subjectList){
    const answers=new Set()
    for(let index=0;index<variantCount;index++){
      const ru=challenge(id,index,'ru'),kk=challenge(id,index,'kk')
      answers.add(ru.answer)
      assert.ok(isTopic(ru.topic))
      assert.equal(ru.topic,kk.topic)
      assert.equal(ru.answer,kk.answer)
      assert.equal(ru.equation,kk.equation)
      assert.equal(ru.title,subjects[id][0])
      assert.equal(kk.title,subjects[id][1])
      for(const key of ['question','hint','why']){
        assert.notEqual(ru[key],kk[key])
        assert.ok(ru[key].length>10&&kk[key].length>10)
      }
      assert.equal(checkAnswer(String(ru.answer),ru.answer),'correct')
      assert.equal(checkAnswer(String(ru.answer).replace('.',','),kk.answer),'correct')
      assert.equal(checkAnswer(String(ru.answer+5),ru.answer),'retry')
      if(id==='graph'){
        assert.equal(ru.observations.length,5)
        assert.equal(Math.max(...ru.observations)-Math.min(...ru.observations),ru.answer)
      }
    }
    assert.equal(answers.size,variantCount)
  }
})
test('first and final examples use the stated numbers and units',()=>{
  assert.deepEqual(subjectList.map(id=>challenge(id,0,'ru').answer),[18,12,75,72,13,25,20,10,2.4,12])
  assert.deepEqual(subjectList.map(id=>challenge(id,4,'kk').answer),[42,56,55,120,33,33,40,18,3.2,16])
  assert.equal(challenge('signal',1,'kk').unit,'с')
  assert.equal(challenge('measure',3,'ru').unit,'мм')
  assert.equal(challenge('volume',2,'kk').unit,'см³')
  assert.throws(()=>challenge('bogus',1,'ru'),RangeError)
  assert.throws(()=>challenge('signal',-1,'ru'),RangeError)
  assert.throws(()=>challenge('maths',variantCount,'kk'),RangeError)
})
test('answer check accepts decimal comma without interpreting formulas or non-finite input',()=>{
  assert.equal(checkAnswer(' 2,40 ',2.4),'correct')
  assert.equal(checkAnswer('02.4',2.4),'correct')
  for(const raw of ['',' ','2,','1e2','0xF','-10','2 + 5','12 см','2.4.5','NaN','Infinity','1\n2','>2']){
    assert.equal(checkAnswer(raw,0),'invalid',raw)
  }
})
