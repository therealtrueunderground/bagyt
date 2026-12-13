import test from 'node:test'
import assert from 'node:assert/strict'
import { curriculumV1, relatedV1, searchV1, v1Node, verifiedCurriculum } from '../src/v1-graph.ts'

const all = searchV1('', 'ru')

test('the Atlas is connected and reversible, with the same meaning in both languages', () => {
  const seen = new Set(['phenomenon:light'])
  for (const id of seen) {
    const ru = v1Node(id, 'ru')
    const kk = v1Node(id, 'kk')
    assert.equal(ru.id, kk.id)
    assert.equal(ru.tool, kk.tool)
    // Russian and Kazakh share the spelling of some school terms.
    if (ru.title === kk.title)
      assert.ok(['Геометрия','Математика','Алгебра','Биология','Экономист','Метеоролог'].includes(ru.title))
    assert.ok(ru.title && kk.title)
    assert.notEqual(ru.detail, kk.detail)
    assert.equal(searchV1(kk.title, 'ru')[0]?.id, id)
    assert.equal(searchV1(ru.title, 'kk')[0]?.id, id)
    const links = relatedV1(id, 'ru')
    assert.ok(links.length)
    assert.equal(new Set(links.map(l => l.id)).size, links.length)
    for (const link of links) {
      assert.notEqual(link.id, id)
      assert.ok(link.why.trim())
      const reverse = relatedV1(link.id, 'ru').find(l => l.id === id)
      assert.equal(reverse.why, link.why)
      assert.equal(reverse.relation, link.relation)
      const translation = relatedV1(id, 'kk').find(l => l.id === link.id)
      assert.ok(translation.why.trim())
      assert.notEqual(translation.why, link.why)
      if (link.group !== ru.group) {
        // A subject can lead to knowledge beyond one workshop.
        if (link.relation === 'studies') {
          assert.deepEqual([ru.id,link.id].map(id => id.split(':')[0]).sort(), ['concept','subject'])
        } else {
          assert.equal(link.relation, 'connects')
          assert.ok(link.id.startsWith('action:') && id.startsWith('action:'))
        }
      }
      seen.add(link.id)
    }
  }
  assert.deepEqual(seen, new Set(all.map(node => node.id)))
})

test('professional actions connect to concepts, tools and optional trials, not to an evaluation', () => {
  for (const route of ['guide','light']) {
    for (const [from, rel, to] of [
      ['profession','performs','action'], ['action','uses','concept'],
      ['tool','enables','action'], ['probe','continuesIn','tool'],
      ['probe','tests','phenomenon'], ['subject','studies','concept'],
      ['template','madeIn','tool'], ['template','applies','concept']
    ]) {
      assert.ok(relatedV1(from + ':' + route, 'kk').some(node =>
        node.id === to + ':' + route && node.tool === route && node.relation === rel))
    }
  }
})

test('search ranks titles, supports RU/KK aliases and Unicode, and never infers a grade', () => {
  for (const [query, expected] of [
    ['ФИЗИКА', 'subject:light'], ['  қазақ — тілі ', 'subject:guide'],
    ['шаңырақ', 'probe:guide'], ['переводчик', 'profession:guide-translate'],
    ['жарық қоюшы', 'profession:light'], ['подобие треуг', 'concept:light'],
    ['математика', 'subject:plan'], ['СӨЙЛЕУ', 'phenomenon:guide'],
    ['КӨЛЕҢКЕ ТЕАТРЫ'.normalize('NFD'), 'interest:light'],
    ['Создать аудиогид', 'template:guide']
  ]) {
    for (const lang of ['ru','kk']) assert.equal(searchV1(query, lang)[0]?.id, expected, query)
  }
  for (const unknown of ['---', '11 класс', '0-сынып', 'математика 4 класс', 'физика аудиогид', '<script>']) {
    assert.deepEqual(searchV1(unknown, 'ru'), [])
  }
  for (const node of all) assert.deepEqual(verifiedCurriculum(node.id), [])
  for (const id of ['__proto__', 'tool:print', 'role:light', undefined]) {
    assert.equal(v1Node(id, 'ru'), undefined)
    assert.deepEqual(relatedV1(id, 'kk'), [])
  }
})

test('editor reachability is explicit, not guessed from the name of a family', () => {
  const active = ['light','guide','plan']
  for (const group of [...active,'nature','evidence','print']) {
    for (const lens of ['interest','subject','concept','phenomenon','profession','action','template']) {
      const result = v1Node(lens+':'+group,'kk')
      assert.equal(result.group, group)
      assert.equal(result.tool, active.includes(group) ? group : null)
    }
    assert.equal(!!v1Node('tool:'+group,'ru'),active.includes(group))
    assert.equal(!!v1Node('probe:'+group,'kk'),['light','guide'].includes(group))
  }
  for (const item of all) {
    if (item.id.startsWith('profession:')) {
      const tasks = relatedV1(item.id,'kk').filter(link=>link.relation==='performs')
      assert.ok(tasks.length)
      for (const task of tasks) {
        const links = relatedV1(task.id,'ru')
        assert.ok(links.some(link=>link.relation==='uses'))
        assert.equal(links.some(link=>link.relation==='enables'),item.tool!==null)
      }
    }
    // The source-comparison object belongs to language, not to a Workshop tool.
    assert.equal(item.tool, item.id!=='concept:guide-reading' && active.includes(item.group) ? item.group : null)
  }
  assert.deepEqual(all.filter(x=>x.id.startsWith('tool:')).map(x=>x.tool).sort(),active.sort())
})

test('class lookup is grounded in proposed rows and cannot mix codes, teaching languages or grades', () => {
  for (const lang of ['ru','kk']) {
    for (const [query,expected] of [
      ['6-сынып','concept:plan'], ['математика 6 класс','concept:plan'],
      ['7 класс алгебра','concept:print'], ['4-сынып көлеңке','concept:light-shadow'],
      ['9 класс геометрия','concept:light'], ['8 сынып орыс тілі','concept:evidence'],
      ['қазақ тілі 8 сынып','concept:evidence'], ['5 класс описание места','concept:guide-description'],
      ['5 сынып мекен','concept:guide-description'], ['8 класс темп речи','concept:guide-audience'],
      ['5 класс информатика робот','concept:robot'], ['7 сынып python','concept:robot'],
      ['9.\u200b3.\u200b3.\u200b7','concept:game'], ['5. 3. 3. 3','concept:robot'],
      ['2 класс знаки','concept:nature-symbol'], ['6.5.1.3','concept:plan'],
      ['сәулетші','profession:plan'], ['дерек','concept:evidence'],
      ['бақылау','concept:nature'], ['шығын','concept:print-unit']
    ]) assert.ok(searchV1(query,lang).some(result=>result.id===expected),query)
    for (const query of ['6.5.1.7','6 класс алгебра','3 класс растение','қазақ тілі 8 сынып ырғақ',
      'казахский язык 8 класс темп речи','5 класс темп речи','орыс тілі 6 сынып',
      '4 класс 1 класс','11 класс','8-сынып геометрия','10.5.1.3']) assert.deepEqual(searchV1(query,lang),[],query)
    for (const item of all) {
      const rows = curriculumV1(item.id,lang)
      assert.deepEqual([...new Set(rows.map(row=>row.grade))],item.grades)
      for (const row of rows) {
        assert.equal(row.status,'proposed')
        assert.equal(row.verification,'unverified_curriculum_draft')
        assert.match(row.source,/^https:\/\/old\.adilet\.zan\.kz\/(rus|kaz)\/docs\/V2200029767#z\d+$/)
        assert.equal(new URL(row.source).pathname.split('/')[1],lang === 'ru' ? 'rus' : 'kaz')
        assert.match(row.revision,/01\.09\.2025/)
        assert.equal(row.checkedOn,'2026-12-12')
        assert.ok(row.objective && row.application && row.objective !== row.application)
        assert.ok(row.outcome.startsWith(row.grade+'.'))
        assert.ok(row.locator)
        if (item.id.startsWith('subject:')) {
          assert.ok(relatedV1(item.id,lang).some(link=>link.relation==='studies' && link.id===row.concept))
        }
      }
    }
  }
})

test('same goal codes in different programmes are not interchangeable or duplicate search results', () => {
  for (const lang of ['ru','kk']) {
    for (const [code,concept] of [['5.3.4.1','concept:guide-description'],['8.2.7.1','concept:evidence']]) {
      const both = curriculumV1(concept,lang).filter(row=>row.code===code)
      assert.deepEqual(both.map(r=>r.teachingLanguage),['kk','ru'])
      assert.notEqual(both[0].objective,both[1].objective)
      assert.notEqual(both[0].source,both[1].source)
      assert.deepEqual(searchV1(code,lang).map(item=>item.id),[concept])
    }
    const [cite,compare] = curriculumV1('concept:evidence',lang)
    assert.match(cite.objective,/автор/)
    assert.match(compare.objective,/противореч|қайшылық/)
    for (const query of ['8.2.7.1 қазақ тілі автор','русский язык 8.2.7.1 противореч','8 класс 8.2.7.1']) {
      assert.deepEqual(searchV1(query,lang).map(row=>row.id),['concept:evidence'],query)
    }
    for (const query of ['8.2.7.1 русский язык автор','8.2.7.1 қазақ тілі қайшылық','5 класс 8.2.7.1',
      '5.3.4.1 8.2.7.1', '6.5.1.3 алгебра','8.1.6.1 қазақ тілі']) assert.deepEqual(searchV1(query,lang),[],query)
    assert.equal(curriculumV1('concept:guide-audience',lang)[0].code,'8.1.6.1')
    assert.match(curriculumV1('concept:guide-audience',lang)[0].objective,/услышан|Тыңдаған/)
    assert.equal(curriculumV1('subject:evidence',lang).length,0,'language goals are not history goals')
    for (const [id,ru,kk] of [
      ['subject:nature','z6339','z174'],['subject:plan','z22610','z198'],
      ['subject:game','z24024','z201'],
      ['subject:print','z23000','z199'],['subject:light-geometry','z23520','z200']
    ]) {
      const rows = curriculumV1(id,lang)
      assert.ok(rows.length)
      assert.ok(rows.every(row=>row.teachingLanguage==='common' && row.source.endsWith('#'+(lang==='ru'?ru:kk))))
    }
  }
})
