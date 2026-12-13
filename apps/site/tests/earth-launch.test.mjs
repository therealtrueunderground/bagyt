import test from 'node:test'
import assert from 'node:assert/strict'
import {editorLink} from '../src/links.ts'
import {readEarthLaunch} from '@bagyt/journeys/earth-launch'
import {initialEarth} from '@bagyt/journeys/earth-model'

test('seasons link carries bounded public model inputs only', () => {
  const state = {...initialEarth('motion'),latitude:-33.92,longitude:18.42,day:353.75,hour:7.5,tilt:0}
  const link = raw => new URL(editorLink(undefined,'kk','seasons',false,undefined,raw))
  const target = link(state)
  assert.deepEqual(readEarthLaunch(target),state)
  assert.equal(editorLink(undefined,'kk','earth',false,undefined,state),null)
  assert.equal(editorLink(undefined,'kk','seasons',false,undefined,{...state,day:0}),null)
  assert.deepEqual(readEarthLaunch(link({...state,latitude:-7.123456,longitude:141.98765})),
    {...state,latitude:-7.1235,longitude:141.9877})
  for (const raw of ['v2:0:0:1:0:0','v1:1e1:0:1:0:0','v1:91:0:1:0:0',
      'v1:0:180.01:1:0:0','v1:0:0:0:0:0','v1:0:0:1.1:0:0','v1:0:0:1:0.1:0',
      'v1:0:0:1:24:0','v1:0:0:1:0:22','v1:0:0:1:0:0:12','v1:0:0:1::0']) {
    const bad = new URL(target)
    bad.searchParams.set('earth',raw)
    assert.equal(readEarthLaunch(bad),undefined,raw)
  }
  for (const [key,value] of [['earth','v1:0:0:1:0:0'],['topic','concept:space-seasons']]) {
    const ambiguous = new URL(target)
    ambiguous.searchParams.append(key,value)
    assert.equal(readEarthLaunch(ambiguous),undefined,key)
  }
  assert.equal(readEarthLaunch(new URL(target.href.replace('#atlas','#path'))),undefined)
})
