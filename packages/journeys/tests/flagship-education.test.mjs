import test from 'node:test'
import assert from 'node:assert/strict'
import { compareFrames, milestones, observations, roles } from '../src/flagship-observations.ts'

test('registered images: compare a feature, not just the height of a column', () => {
  assert.deepEqual(compareFrames('astronomer',2,4),{a:[8,4],b:[8,2],delta:[0,-2]})
  assert.deepEqual(compareFrames('cosmonaut',0,3).delta,[5,2])
  assert.deepEqual(compareFrames('analyst',1,3).delta,[-2,0])
  assert.deepEqual(compareFrames('analyst',1,2),{a:[8,3],b:null,delta:null})
  assert.throws(()=>compareFrames('analyst',2,0),RangeError)
  assert.throws(()=>compareFrames('cosmonaut',0,5),RangeError)
  for (const role of roles) {
    const {frames} = observations[role]
    frames.forEach((a,i)=>{
      if (!a) return
      assert.ok(a[0]>=0 && a[0]<=12 && a[1]>=0 && a[1]<=6)
      frames.forEach((b,j)=>{
        const {delta} = compareFrames(role,i,j)
        if (!b) assert.equal(delta,null)
        else assert.deepEqual([a[0]+delta[0],a[1]+delta[1]],b)
      })
    })
  }
})

test('two complete editions, ordered dates and first-party references only', () => {
  assert.deepEqual(milestones.map(m=>m.year),[1610,1687,1957,1961,1991,1994,2014,2015])
  for (const role of roles) {
    const row = observations[role]
    assert.ok(milestones.some(m=>m.year===row.year))
    for (const key of ['name','question','task','limit','paper']) {
      const {ru,kk} = row[key]
      assert.ok(ru.trim() && kk.trim())
      if (key!=='name') assert.notEqual(ru,kk)
    }
  }
  for (const m of milestones) {
    for (const lang of ['ru','kk']) {
      assert.ok(m.title[lang].trim() && m.fact[lang].trim() && m.credit[lang].trim())
      const {origin,search} = new URL(m.url[lang])
      assert.ok(['https://www.nasa.gov','https://science.nasa.gov','https://www.gov.kz'].includes(origin))
      assert.ok(!search || search==='?lang='+lang)
    }
    assert.notEqual(m.fact.ru,m.fact.kk)
  }
})
