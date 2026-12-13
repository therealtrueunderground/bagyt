import test from 'node:test'
import assert from 'node:assert/strict'
import {initialEarth} from '../src/earth-model.ts'
import {compare, evidenceReport, isEarthEvidenceSnapshot} from '../src/earth-evidence-state.ts'

test('a saved comparison needs both a complete prediction and its actual second endpoint', () => {
  const state=Object.freeze(initialEarth())
  for (const branch of ['atmosphere','motion']) {
    for (const step of ['control','contrast']) {
      const snapshot=Object.freeze({version:1,branch,prediction:'parallel',step})
      const {end}=evidenceReport(snapshot,state)
      const valid=(v,s=end)=>isEarthEvidenceSnapshot(v,s)
      assert.ok(valid(JSON.parse(JSON.stringify(snapshot))))
      assert.equal(valid(snapshot,compare(state,branch,'first').end),false)
      assert.equal(valid(snapshot,{...end,mode:'interior'}),false)
      for (const invalid of [undefined,null,[],Object.create(snapshot),
        {...snapshot,version:2},{...snapshot,temperature:0},{...snapshot,prediction:'unsure'},
        {...snapshot,step:'first'},{...snapshot,step:step==='control'?'contrast':'control'}]) {
        assert.equal(valid(invalid),false)
      }
      if (branch==='motion') {
        assert.equal(valid(snapshot,{...end,hour:13}),false)
        assert.equal(valid(snapshot,{...end,tilt:end.tilt?0:23.44}),false)
        assert.equal(valid(snapshot,{...end,day:171.25}),false)
      } else assert.equal(valid(snapshot,{...end,alt:end.alt+.5}),false)
    }
  }
})

test('each bilingual Guide seed keeps the choice, both pairs and limits even after the user moves the globe', () => {
  // Other controls include an inactive pressure reading. They must not leak into
  // the chosen samples, nor should the forecast affect what the model computes.
  const moved={...initialEarth('atmosphere'),latitude:90,longitude:-150,day:80,tilt:0,hour:5,air:4,alt:80}
  for (const branch of ['atmosphere','motion']) for (const step of ['control','contrast']) {
    const report=prediction=>evidenceReport({version:1,branch,step,prediction},moved)
    const a=report('parallel'), b=report('diverge')
    assert.deepEqual(a.end,b.end)
    for (const lang of ['ru','kk']) {
      assert.notEqual(a.pair[lang],b.pair[lang])
      for (const text of [a.pair[lang],b.pair[lang]]) {
        assert.ok(text.length<=800)
        assert.doesNotMatch(text,/NaN|undefined|Infinity/)
        if (branch==='atmosphere') {
          assert.match(text,/5 → 10 км/)
          assert.match(text,step==='control'?/2 → 8 км/:/20 → 35 км/)
          assert.equal(text.match(/гПа/g)?.length,2)
          assert.match(text,lang==='ru'?/не прогноз/:/болжамы емес/)
        } else {
          assert.match(text,/Астана/)
          assert.match(text,step==='control'?/12 → 12/:/Кейптаун/)
          assert.match(text,lang==='ru'?/не меняет расстояние/:/қашықтық өзгермейді/)
        }
      }
    }
  }
})
