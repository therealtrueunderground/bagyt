import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copy, entries, entryForQuery, paths, routeOrder, searchTerms, staleSuggestion } from '../src/copy.ts'
import { assess, isKnownArtifact, matches, ready, toggle, validText } from '../src/model.ts'

test('announcement and reprint never become a second witness; removing a witness reverses the inference', () => {
  const poster = Object.freeze(['poster'])
  const two = toggle(poster, 'copy')
  const three = toggle(two, 'diary')
  assert.deepEqual(poster, ['poster'])
  assert.deepEqual(assess(two, 'opened'), {origins:1, duplicate:true, supported:false, reason:'needWitness'})
  assert.equal(assess(three, 'opened').reason, 'both')
  assert.equal(assess(three, 'opened').origins, 2)
  assert.deepEqual(toggle(three, 'diary'), two)
  assert.deepEqual(toggle(three, 'copy'), ['poster','diary'])
})

test('all eight selections, three kinds of statement, no score for the words', () => {
  for (const [selected, expected] of [
    [[], [false,false,false]], [['poster'], [true,false,true]], [['copy'], [true,false,true]],
    [['poster','copy'], [true,false,true]], [['diary'], [false,true,true]],
    [['poster','diary'], [true,true,true]], [['copy','diary'], [true,true,true]],
    [['copy','poster','diary'], [true,true,true]]
  ]) {
    const checks = ['announced','opened','uncertain'].map(claim => ready('Мой текст', selected, claim))
    assert.deepEqual(checks, expected)
  }
  for(const text of ['   ', 'а'.repeat(501), '\ud800']) assert.equal(ready(text,['poster'],'announced'),false)
  assert.equal(validText('ӘӨҰҮіҒҢқ\n😀'),true)
  assert.equal(ready('ә'.repeat(500),['copy'],'announced'),true)
})

test('opaque future, malformed and ambiguous artifacts are not opened for destructive editing', () => {
  const valid = {v:1, claim:'uncertain', text:'Бір сұрақ', sources:['diary'], confirmed:true}
  assert.equal(isKnownArtifact(JSON.parse(JSON.stringify(valid))),true)
  for(const patch of [
    {v:2}, {claim:'never'}, {text:2}, {text:'\0'}, {confirmed:1},
    {sources:['diary','diary']}, {sources:['other']}, {extra:'keep me'}
  ]) assert.equal(isKnownArtifact({...valid,...patch}),false)
  for(const value of [null, undefined, [], false]) assert.equal(isKnownArtifact(value),false)
})

test('local search respects Kazakh letters, variant spaces, unsupported queries and multiword prefixes', () => {
  const terms = 'Көрме • Тіл; тарих Әңгіме. История   съёмка'
  for(const q of ['ТІЛ  әңгіме', 'көр', 'истор съе', '   ']) assert.equal(matches(q,terms),true)
  for(const q of ['қөр', 'кор', 'история космос', '???']) assert.equal(matches(q,terms),false)
})

test('all five entry points lead to six real tools in both languages', () => {
  assert.deepEqual(entries,['interest','subject','topic','profession','goal'])
  assert.deepEqual(paths,['evidence','workshop','light','guide','nature','print'])
  for(const entry of entries) assert.deepEqual([...routeOrder[entry]].sort(), [...paths].sort())
  for(const locale of Object.values(copy)){
    for(const key of entries){
      const {name,easy,links}=locale.starts[key]
      assert.ok(name && easy)
      assert.deepEqual(Object.keys(links).sort(),[...paths].sort())
      for(const path of paths){
        const edge=links[path]
        assert.ok(edge.why && edge.try && edge.why!==edge.try && locale.challenge[path])
        assert.ok(matches(edge.title,searchTerms.get(path)))
        assert.equal(entryForQuery(edge.title), key, edge.title)
      }
    }
    for(const path of paths){
      assert.equal(new Set(entries.map(key=>locale.starts[key].links[path].title)).size,5)
    }
  }
  const search=query=>paths.filter(path=>matches(query,searchTerms.get(path)))
  for(const query of ['первоисточник','түпнұсқа','куратор','тарих куратор'])assert.deepEqual(search(query),['evidence'])
  for(const query of ['масштаб','сәулетші','архитектор математика','Залды жобалау'])assert.deepEqual(search(query),['workshop'])
  for(const query of ['логарифмы','???','9 класс'])assert.deepEqual(search(query),[])
  assert.deepEqual(search('көрме'),['evidence','workshop'])
  for(const query of ['ХУДОЖНИК ПО СВЕТУ','сценограф','тень','көлеңке','Жарық театры','ұқсастық','физика өнер'])
    assert.deepEqual(search(query),['light'],query)
  for(const query of ['аудиогид','переводчик','аудармашы','әдебиет','аударма тіл','языки экскурсия'])
    assert.deepEqual(search(query),['guide'],query)
  assert.deepEqual(search('языки'),['evidence','guide'])
  for(const word of ['биология','натуралист','жапырақ'])assert.deepEqual(search(word),['nature'])
  for(const word of ['полиграфия','типография','таралым'])assert.deepEqual(search(word),['print'])
  for(const [title,id] of [['Городской атлас природы','nature'],['Қала табиғатының атласы','nature'],['Мастерская тиража','print'],['Таралым шеберханасы','print']]){
    assert.deepEqual(search(title),[id])
    assert.equal(entryForQuery(title),'goal')
  }
  for(const locale of Object.values(copy)){
    for(const path of paths){
      const {tool,output,decision}=locale.routes[path]
      assert.ok(decision && output && tool)
      assert.ok(search(tool).includes(path))
      assert.ok(search(output).includes(path))
    }
  }
  for(const [query,lens] of [['ИСТОРИЯ','subject'],['масштаб','topic'],['Сәулетші','profession'],
    ['куратор','profession'],['Залды жобалау','goal'],['математика','subject'],
    ['тень','topic'],['физика','subject'],['сценограф','profession'],['переводчик','profession'],
    ['аудиогид','goal'],['ҚАЗАҚ   ТІЛІ','subject'],['Көлеңке','topic'],['аудармашы','profession'],
    ['масш','undefined'],['неизвестный','undefined']]){
    assert.equal(String(entryForQuery(query)),lens)
  }
})

test('single-word concepts do not become professions just because an occupational title mentions them', () => {
  for(const [lens, words] of [
    ['topic', ['ЖАРЫҚ','свет','оптика','аударма','перевод']],
    ['goal', ['көрме','выставка','театр света','Жарық театры']],
    ['profession', ['Жарық қоюшы суретші','Художник по свету','куратор']]
  ]) {
    for (const word of words) {
      assert.equal(entryForQuery(word),lens,word)
      assert.ok(paths.some(path=>matches(word,searchTerms.get(path))),word)
    }
  }
})

test('switching a saved preset to another thought requires deliberate action, never rewrites authors', () => {
  for(const {examplesByClaim} of Object.values(copy)) {
    for (const [id,preset] of Object.entries(examplesByClaim)) {
      for(const next of Object.keys(examplesByClaim)) assert.equal(staleSuggestion(preset,next),id !== next)
      assert.equal(staleSuggestion('Моя подпись',id),false)
      assert.equal(staleSuggestion('Өз нұсқам',id),false)
    }
  }
})

test('both authored versions preserve the source relationship and a usable keyboard-free label', () => {
  for (const lang of ['ru', 'kk']) {
    const {sources,examplesByClaim,routes} = copy[lang]
    assert.equal(sources.poster.quote,sources.copy.quote)
    assert.match(sources.poster.quote,/1998/)
    assert.match(sources.diary.origin,/1999/)
    for (const [id,doc] of Object.entries(sources)) {
      assert.ok(doc.name && doc.origin && doc.limit)
      assert.match(doc.cue,id === 'diary' ? /1999/ : /1998/)
    }
    for (const [id,template] of Object.entries(examplesByClaim)) {
      const material = id === 'opened' ? 'diary' : 'poster'
      assert.ok(ready(template,[material],id))
    }
    for (const [topic,route] of [
      ['история','evidence'],['куратор','evidence'],['архитектор','workshop'],['масштаб','workshop'],
      ['тарих','evidence'],['дереккөз','evidence'],['сәулетші','workshop']
    ]) {
      const bothLanguages = routes[route].tags + ' ' + copy[lang === 'kk' ? 'ru' : 'kk'].routes[route].tags
      assert.ok(matches(topic,bothLanguages))
    }
  }
})
