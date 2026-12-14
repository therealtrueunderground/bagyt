import test from 'node:test'
import assert from 'node:assert/strict'
import { relatedV1, searchV1, v1Node } from '../src/v1-graph.ts'
import { notes } from '../src/v1-atlas-notes.ts'
import { examples } from '../src/v1-atlas-content.ts'
import { bandComparison, contactReport, isCoreView, isLakeView, lakeReport } from '../src/v1-earth-observations.ts'
import { startHistory, isCharynRecord, charynReport } from '../src/v1-charyn.ts'

test('every entity has a distinct bilingual consequence, not a repeated title or trial prompt', () => {
  for (const lang of ['ru','kk']) {
    const pages = searchV1('',lang)
    assert.deepEqual(new Set(Object.keys(notes)), new Set(pages.map(page => page.id)))
    const unique = new Set()
    for (const page of pages) {
      const note = notes[page.id][lang]
      assert.notEqual(notes[page.id].ru, notes[page.id].kk)
      assert.ok(note.trim() && note !== page.title && note !== page.detail)
      assert.ok(!unique.has(note),page.id)
      unique.add(note)
    }
  }
})

test('space supports independent paths with a profession, subject and project, not a mandatory relay exercise', () => {
  for (const lang of ['ru','kk']) {
    const links = (from, relation) => relatedV1(from,lang).filter(row => row.relation === relation)
    const directions = links('interest:space','notices')
    for (const suffix of ['-sky','-planet','-star','-orbit','']) {
      const id = 'phenomenon:space'+suffix
      assert.ok(directions.some(p => p.id === id && !p.tool), id)
      const knowledge = 'concept:space'+suffix
      assert.ok(links(id,'explains').some(p=>p.id === knowledge))
      assert.ok(links(knowledge,'studies').length)
      assert.ok(links(knowledge,'applies').length)
      assert.ok(links(knowledge,'uses').some(a=>links(a.id,'performs').length))
    }
    for (const [word,id] of [['телескоп','action:space-sky'],['Темірқазық','concept:space-sky'],
      ['9.2.2.7 физика','concept:space-orbit'],['3.4.3.1','concept:space-sky'],
      ['2.4.2.2','concept:space-planet'],['Гравитация','phenomenon:space-orbit']]) {
      assert.ok(searchV1(word, lang).some(row=>row.id===id),word)
    }
  }
})

test('thematic entry → phenomenon → concept → action has a real subject, a role and an offline project', () => {
  for (const lang of ['ru','kk']) {
    for (const topic of ['game','game-code','robot','space','transit','clinic','print-art']) {
      const id = 'interest:'+topic
      const entry = v1Node(id,lang)
      const links = (from, relation) => relatedV1(from,lang).filter(row => row.relation === relation)
      const concepts = links(id,'notices').flatMap(p => links(p.id,'explains'))
      assert.equal(entry.tool, null)
      assert.ok(concepts.some(c => links(c.id,'studies').length && links(c.id,'applies').length &&
        links(c.id,'uses').some(a => links(a.id,'performs').length)), id)
      const sample = examples[lang][topic === 'print-art' ? 'art' : entry.group]
      assert.ok(sample.ask && sample.why && sample.rows.length > 1)
      assert.ok(sample.rows.every(row => row.length === sample.columns.length))
    }
  }
})

test('Earth work is reachable from either hub, profession and action, in both languages', () => {
  const professions = [
    ['geologist','геолог','ұңғыма','strata'],
    ['weather','метеоролог','ауа райы','seasons'],
    ['sensing','ДЗЗ','ЖҚЗ','pixels']
  ]
  for (const lang of ['ru','kk']) {
    for (const [key, ruAlias, kkAlias, concept] of professions) {
      const role = 'profession:space-' + key
      const action = 'action:space-' + key
      for (const hub of ['interest:space','phenomenon:space-earth'])
        assert.ok(relatedV1(hub,lang).some(path => path.id === role && path.why))
      for (const term of [ruAlias,kkAlias])
        assert.ok(searchV1(term,lang).some(row => row.id === role))
      assert.ok(relatedV1(role,lang).some(row => row.id === action && row.relation === 'performs'))
      assert.ok(relatedV1(action,lang).some(row => row.id === 'concept:space-' + concept && row.relation === 'uses'))
      assert.ok(relatedV1('concept:space-' + concept,lang).some(row => row.relation === 'studies'))
    }
  }
})

test('core estimate stays a hypothesis until checked; its receipt does not turn into a measured value', () => {
  const baseline = contactReport(undefined,true)
  assert.equal(baseline.guess,4)
  assert.equal(baseline.difference,1)
  for (const lang of ['ru','kk']) {
    assert.notEqual(baseline.finding[lang],contactReport(4,true).finding[lang])
    assert.doesNotMatch(baseline.finding[lang],/Моя оценка|берген бағам/)
  }
  for (const guess of [1,4,5,7]) {
    const before = contactReport(guess,false)
    const checked = contactReport(guess,true)
    assert.equal(before.difference,undefined)
    assert.equal(checked.difference,Math.abs(guess - 5))
    for (const lang of ['ru','kk']) {
      assert.ok(checked.finding[lang].includes(guess + ' м'))
      assert.ok(checked.finding[lang].includes('5 м'))
      assert.ok(checked.finding[lang].length < 700)
      assert.notEqual(before.finding[lang],checked.finding[lang])
    }
  }
  for (const bad of [0,8,1.2,Infinity,NaN]) assert.throws(()=>contactReport(bad,false), RangeError)
})

test('all partial cloud checks bound all remaining maps, including a tie and an early decision', () => {
  // Independent oracle: try all possible wet/dry assignments behind the four clouds.
  const spots = [1,2,7,11]
  const wet = [1,2,7]
  for (let mask = 0; mask < 16; mask++) {
    const checked = spots.filter((_,i)=>mask & (1 << i))
    const survey = lakeReport(checked)
    const possibilities = []
    for (let candidate=0; candidate < 16; candidate++) {
      const water = spots.filter((_,i)=>candidate & (1 << i))
      if (checked.every(spot => wet.includes(spot) === water.includes(spot)))
        possibilities.push(300 + 100 * water.length)
    }
    assert.equal(survey.reference,500)
    assert.equal(survey.min,Math.min(...possibilities))
    assert.equal(survey.max,Math.max(...possibilities))
    assert.equal(survey.increase,possibilities.every(n=>n > 500))
    assert.equal(survey.remaining,4 - checked.length)
    assert.deepEqual(lakeReport([...checked,...checked].reverse()),survey)
    assert.notEqual(survey.finding.kk,survey.finding.ru)
    for (const lang of ['ru','kk']) {
      assert.ok(survey.finding[lang].includes(survey.range + ' м²'))
      assert.ok(survey.finding[lang].length < 700)
    }
  }
  assert.equal(lakeReport([1,2]).increase,false)
  assert.equal(lakeReport([1,2,7]).increase,true)
  assert.equal(lakeReport(spots).range,'600')
})

test('two measured channels of the July scene are independent from shore observations', () => {
  const green=[9,null,null,14,8,8,15,null,11,12,18,null]
  const infrared=[32,null,null,20,15,2,4,null,28,17,7,null]
  const difference=[-23,null,null,-6,-7,6,11,null,-17,-5,11,null]
  const cloudy=[1,2,7,11]
  for (const [channel,values] of Object.entries({green,infrared,difference})) {
    for (const point of [0,3,4,6,8,9,10]) {
      const pair=bandComparison(channel,point)
      assert.deepEqual(pair.values,values)
      assert.equal(pair.water,values[5])
      assert.equal(pair.sample,values[point])
      assert.equal(pair.target,[6,10].includes(point)?'W':'L')
      // A different combination of bands cannot create data under a cloud.
      for (const checked of [[],[1,7],cloudy]) {
        const summary=lakeReport(checked,pair)
        assert.equal(summary.range,lakeReport(checked).range)
        for (const i of cloudy) assert.equal(pair.values[i],null)
        for (const lang of ['ru','kk']) {
          assert.ok(summary.finding[lang].includes(pair.caption[lang]))
          assert.ok(summary.finding[lang].length<=600)
        }
      }
    }
    for (const point of [...cloudy,5,4.5,NaN,-1,12]) assert.throws(()=>bandComparison(channel,point),RangeError)
  }
  assert.throws(()=>bandComparison('forecast',4),RangeError)
})

test('only reachable choices from the role trials restore; never trust a stored answer', () => {
  const lake={channel:'green',point:4,checked:[1,7],include:true}
  assert.ok(isLakeView(lake))
  for (const v of [undefined,null,{}, {...lake,channel:'other'}, {...lake,point:11}, {...lake,point:5},
    {...lake,checked:[0]}, {...lake,checked:[1,1]}, {...lake,include:1}, {...lake,answer:600}]) assert.equal(isLakeView(v),false)
  for (const depth of [null,1,7]) assert.ok(isCoreView({depth,opened:true}))
  for (const depth of [undefined,0,8,1.5,'5']) assert.equal(isCoreView({depth,opened:true}),false)
  assert.equal(isCoreView({depth:4,opened:false,difference:0}),false)
})

test('Charyn dates attach to different events; no combination proves a first visit', () => {
  const page = 'phenomenon:evidence-charyn'
  const criteria = {
    park:['decree',2004], reserve:['unesco',2018], photo:['photo',2019], visitors:[undefined,undefined]
  }
  for (const lang of ['ru','kk']) {
    for (const term of ['Чарын','Шарын','ЮНЕСКО'])
      assert.ok(searchV1(term,lang).some(entry => entry.id === page))
    for (const route of ['interest:evidence','profession:evidence','profession:evidence-curator'])
      assert.ok(relatedV1(route,lang).some(link=>link.id===page && link.why))
    for (let mask=0;mask<8;mask++) {
      for (const [question,[witness,year]] of Object.entries(criteria)) {
        const docs = {decree:Boolean(mask&1),unesco:Boolean(mask&2),photo:Boolean(mask&4)}
        const record = {...startHistory('historian'),question,documents:docs}
        const before = JSON.stringify(record)
        const report = charynReport(record,lang)
        assert.equal(report.witness,docs[witness]?witness:undefined)
        const otherQuestions=Object.entries(criteria)
          .filter(([key,[id]])=>key!==question && docs[id]).map(([key])=>key)
        assert.deepEqual(report.alternatives.map(x=>x.answers),otherQuestions)
        for (const next of otherQuestions) {
          const reframed=charynReport({...record,question:next},lang)
          assert.deepEqual(reframed.selected,report.selected)
          assert.equal(reframed.witness,criteria[next][0])
          if (next==='photo') assert.match(reframed.stops[0][lang],/Flickr.*2019.*2024/)
        }
        assert.equal(JSON.stringify(record),before)
        const script = report.stops[0][lang]
        if (report.witness) {
          assert.ok(script.includes(String(year)))
          assert.ok(script.includes(report.limitation[lang]))
        } else assert.doesNotMatch(script,/2004|2018|2019/)
        if (mask === 0) assert.match(script,lang==='ru'?/источники не проверены/:/Дереккөздер әзірге тексерілген жоқ/)
        else if (question === 'visitors') assert.match(script,lang==='ru'?/В выбранных материалах нет даты первого визита/:/Таңдалған деректерде алғашқы келушілердің келген күні жоқ/)
      }
    }
  }
})

test('Museum caption changes both languages without modifying the historical evidence or accepting an unknown replay', () => {
  const base = startHistory('curator')
  base.documents.decree = true
  for (const context of [true,false]) for (const image of [true,false]) {
    const record = {...base,kept:{context,image}}
    assert.ok(isCharynRecord(JSON.parse(JSON.stringify(record))))
    const {stops} = charynReport(record,'kk')
    for (const lang of ['ru','kk']) {
      assert.equal(stops[0][lang],charynReport(base,'ru').stops[0][lang])
      assert.equal(/мұнара|башни/.test(stops[1][lang]),image)
      assert.equal(/Чарын|Шарын/.test(stops[1][lang]),context)
    }
  }
  for (const invalid of [null,{...base,v:2},{...base,question:'__proto__'},{...base,role:'visitor'},
    {...base,documents:{...base.documents,photo:1}},{...base,kept:{image:true}},{...base,url:'unknown'}])
    assert.equal(isCharynRecord(invalid),false)
})
