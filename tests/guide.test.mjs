import assert from 'node:assert/strict'
import test from 'node:test'
import {
  answerFor, createGuideAdapter, createStructuredGuideAdapter, guideTitle, initialTurn, intentFor, movesFor,
  nextTurn, recommend, topicFor,
} from '../packages/workspace/src/guide-core.ts'
import {
  androidWebView, browserRecognition, dictate, dictationStatus, localVoice, prepareDictation,
} from '../packages/workspace/src/guide-voice.ts'

import { courses } from '../packages/workspace/src/learning-catalog.mjs'
import { kinds } from '../packages/workspace/src/lab-system-model.ts'
const context = { locale: 'ru', section: 'engineering', selected: 'Датчик цвета', goal: 'Разобрать поток' }
const reading = { locale: 'ru', section: 'reading', selected: 'Том I' }

test('Guide: lesson IDs route to their own curricula, in either locale', () => {
  for (const locale of ['ru', 'kk']) {
    for (const [taskId, expected] of [
      ['moon-phases', 'sky'], ['earth-layers', 'sky'], ['reading-evidence', 'reading'],
      ['logic-condition', 'intelligence'], ['sorter-observation', 'engineering'], ['station-scale', 'workshop'],
    ]) {
      const host = { section:'lesson', taskId, locale, assessed:true }
      assert.equal(topicFor(host), expected, taskId)
      const turn = initialTurn(host, 'дай ответ')
      const stages = [turn,nextTurn(turn),nextTurn(nextTurn(turn))]
      assert.equal(new Set(stages.map(s => answerFor(host,s))).size, 3)
      assert.match(answerFor(host,turn), /\?/)
    }
  }
  assert.equal(topicFor({section:'atlas', selected:'Планета Земля'}), 'sky')
  assert.equal(topicFor({section:'atlas', selected:'Жер'}), 'sky')
})

test('Guide: each actual lesson has three distinct prompts in RU/KK without reading answers', () => {
  const routes = {
    'moon-phases': 'sky', 'earth-layers': 'sky', 'station-scale': 'workshop',
    'station-volume': 'workshop', 'station-resources': 'workshop', 'signal-delay': 'sky',
    'observation-data': 'data', 'sorter-observation': 'engineering', 'virtual-circuit': 'circuit',
    'logic-condition': 'intelligence', 'reading-evidence': 'reading', 'cover-contrast': 'cover',
    'choose-resistor':'circuit', 'two-loads':'circuit', 'motor-power':'circuit', 'gear-ratio':'engineering',
    'line-rate':'engineering', 'sensor-threshold':'engineering', 'sensor-sampling':'engineering', 'logic-gates':'intelligence',
    'logic-memory':'intelligence', 'logic-timer':'engineering', 'feedback-speed':'engineering', 'fault-finding':'engineering', 'line-project':'engineering',
    'conveyor-motion':'engineering', 'history-draft':'reading', 'history-label':'reading', 'sample-variation':'data',
    'stellar-distance':'sky', 'stellar-background':'sky',
    'water-phases':'workshop', 'salt-in-water':'workshop', 'water-ledger':'workshop',
    'calendar-gap':'atlas', 'season-overlap':'atlas', 'green-map':'atlas',
    'notice-facts':'language', 'clear-actor':'language', 'two-language-poster':'language',
    'plan-scale':'atlas', 'route-length':'atlas', 'map-limits':'atlas',
    'time-limit':'data', 'opportunity-cost':'data', 'last-half-hour':'data',
    'variable-trace':'data', 'branch-order':'data', 'loop-total':'data', 'list-count':'data', 'function-reuse':'data', 'find-bug':'data',
    'main-idea':'language', 'fact-opinion':'language', 'cause-order':'language', 'between-lines':'language', 'two-sources':'language', 'exact-summary':'language',
    'plain-words':'language', 'notice-numbers':'language', 'reader-first':'language',
    'mean-median':'data', 'chart-axis':'data', 'percent-of-what':'data', 'who-was-asked':'data', 'chance-memory':'data', 'fair-profit':'data', 'unit-price':'data', 'saving-goal':'data', 'year-zero':'data',
    'walk-or-ride':'atlas', 'map-compass':'atlas', 'contour-lines':'atlas', 'bloom-shift':'atlas', 'one-year-trend':'atlas', 'day-length':'atlas',
    'salt-share':'workshop', 'evaporate-salt':'workshop', 'water-count':'workshop',
    'first-glance':'cover', 'near-together':'cover', 'colour-alone':'cover', 'chart-kind':'cover', 'line-length':'cover',
    'source-kind':'language', 'source-silence':'language', 'out-of-time':'language',
    'flux-square':'sky', 'star-colour':'sky', 'planet-dip':'sky', 'stack-photos':'sky', 'moon-weight':'sky',
    'braking-height':'sky', 'wrong-labels':'data', 'switch-off-first':'circuit',
    'wheel-grip':'engineering', 'repeat-bug':'data', 'greedy-choice':'data', 'who-is-asking':'data', 'text-not-command':'data', 'password-print':'data',
  }
  const lessons = courses.flatMap(c => c.modules.flatMap(m => m.lessons))
  assert.deepEqual(lessons.map(l => l.id).sort(), Object.keys(routes).sort())
  for (const locale of ['ru', 'kk']) {
    const starts = new Set()
    for (const lesson of lessons) {
      const host = { section: 'lesson', locale, taskId: lesson.id, assessed: true, diagnostic: 'SECRET' }
      const turn = initialTurn(host, locale === 'ru' ? 'Дай решение целиком' : 'Дұрыс жауапты айт')
      assert.equal(turn.intent, 'author')
      const expected = routes[lesson.id]
      assert.equal(topicFor(host), expected, lesson.id)
      // Authorship questions in language lessons use the independent writing guard.
      assert.equal(turn.topic, expected === 'language' ? 'reading' : expected, lesson.id)
      const replies = [turn, nextTurn(turn), nextTurn(nextTurn(turn))].map(stage => answerFor(host, stage))
      assert.equal(new Set(replies).size, 3)
      assert.match(replies[0], /\?/)
      starts.add(replies[0])
      assert.doesNotMatch(replies.join(' '), /SECRET|0[,.]48|0[,.]25|250 мА|7[,.]5|27 м³|17 точек|17 нүкте/)
    }
    assert.equal(starts.size, lessons.length)
  }
})

test('Guide: stable object type beats arbitrary labels and scopes hints to the active lab', () => {
  const plans = new Set()
  for (const selectionKind of kinds) {
    const host = { ...context, project: 'PRIVATE', selectionKind, selected: 'Книга · Лампа · Датчик · PRIVATE' }
    const turn = initialTurn(host, '', 'plan')
    const reply = answerFor(host, turn)
    assert.doesNotMatch(reply, /PRIVATE/)
    assert.match(reply, /\?/)
    assert.notEqual(reply, answerFor({ ...host, locale: 'kk' }, turn))
    plans.add(reply)
  }
  assert.equal(plans.size, kinds.length)
  assert.equal(topicFor({ ...context, selectionKind: 'switch' }), 'circuit')
  assert.equal(topicFor({ ...context, selectionKind: 'chart' }), 'data')
  assert.equal(topicFor({ ...context, selectionKind: 'loop' }), 'intelligence')
  assert.equal(topicFor({ ...reading, selectionKind: 'loop' }), 'reading')
  assert.equal(topicFor({ ...reading, taskId: 'virtual-circuit' }), 'reading')
  assert.equal(topicFor({ ...context, selectionKind: 'constructor' }), 'engineering')
  assert.equal(topicFor({ section: 'explore', taskId: 'phenomenon:space-earth' }), 'sky')
  assert.equal(topicFor({ section: 'atlas', selected: 'Мамандықтар' }), 'career')
})

test('Guide: Community reflects compatibility checks and current installation status', () => {
  const hint = state => {
    const host = { locale: 'ru', section: 'community', taskId: 'community.details.' + state }
    return answerFor(host, nextTurn(initialTurn(host, '', 'plan')))
  }
  assert.match(hint('active'), /Открой пример/)
  assert.match(hint('disabled'), /отключённый набор/)
  assert.match(hint('available'), /совместимость/)
})

test('Guide: assessed help asks first and never echoes the solution, but glossary answers off-task', () => {
  const sensor = {locale:'kk',section:'engineering',diagnostic:'Сигнал келесі блокқа жетпеді'}
  assert.equal(initialTurn(sensor,'Датчик деген не?').reference,'sensor')
  assert.equal(initialTurn(sensor,'Датчик неге жұмыс істемейді?').reference,undefined)
  for (const [locale, phrase, pattern, first] of [
    ['ru', 'Что такое фаза Луны?', /видимая с Земли/, /Что ты уже знаешь/],
    ['kk', 'Ай фазасы деген не?', /Жерден қарағанда/, /не білесің/],
  ]) {
    const host = { locale, section:'lesson', taskId:'moon-phases' }
    const freeTurn = initialTurn(host, phrase)
    assert.equal(freeTurn.reference, 'phase')
    assert.deepEqual(movesFor(freeTurn), ['question'])
    assert.match(answerFor(host,freeTurn),pattern)
    const assessed = { ...host, assessed:true, diagnostic:'Правильный ответ SECRET' }
    const turn = initialTurn(assessed, phrase)
    assert.equal(turn.reference,undefined)
    const response = answerFor(assessed,turn)
    assert.match(response, first)
    assert.doesNotMatch(response,pattern)
    assert.doesNotMatch(answerFor(assessed,initialTurn(assessed,'', 'diagnose')), /SECRET/)
    const tried = answerFor({...assessed, attempts:1},turn)
    assert.notEqual(tried, response)
    assert.match(tried, /\?/)
  }
  const host = { locale:'ru', section:'lesson', taskId:'station-scale',assessed:true, attempts:1,issue:'Неверные единицы' }
  assert.match(answerFor(host, nextTurn(initialTurn(host,'Не получается'))), /площадь и объём/)
})

test('Guide: diagnostic, selection and excerpt inform local help, but never the adapter', async () => {
  const local = { ...reading, excerpt:'Вечер был тихим. ' + 'а'.repeat(100) + 'PRIVATE-TAIL', diagnostic:'PRIVATE-DETAIL', selected:'PRIVATE-SELECTED' }
  const turn = initialTurn(local,'С чего начать?')
  assert.match(answerFor(local,turn),/Вечер был тихим/)
  assert.doesNotMatch(answerFor(local,turn),/PRIVATE/)
  assert.doesNotMatch(answerFor(local, initialTurn(local,'Напиши отзыв за меня')),/Вечер был/)
  const formatted = {locale:'ru', section:'intelligence', diagnostic:'Блок не получает вход'}
  const t = initialTurn(formatted,'')
  assert.equal(t.intent,'diagnose')
  assert.match(answerFor(formatted,t), /Блок не получает вход/)
  const events = []
  const adapter = createStructuredGuideAdapter(async payload => {
    events.push(payload)
    return {move:'question'}
  })
  const ac = new AbortController()
  assert.equal(await recommend(local,turn,adapter,ac.signal),'question')
  assert.equal(events[0].hasIssue,true)
  assert.equal(events[0].hasSelection,true)
  assert.doesNotMatch(JSON.stringify(events),/PRIVATE|тихим|начать/)
  for (const response of [null, {}, { move:'execute' }, {move:'verify'}, 'question']) {
    const invalid = createStructuredGuideAdapter(async () => response)
    assert.equal(await recommend(local,turn,invalid,ac.signal),undefined)
  }
  ac.abort()
  assert.equal(await recommend(local,turn,adapter,ac.signal),undefined)
  assert.equal(events.length,1)
})

test('Guide: all host sections have localized questions, experiments and checks', () => {
  const topics = [
    ['home', ''], ['atlas', ''], ['atlas', 'Профессия'], ['workshop', ''],
    ['workshop', 'Конструктор'], ['workshop', 'Планеты'], ['lunar', ''],
    ['engineering', 'Датчик'], ['engineering', 'Электрическая цепь'],
    ['intelligence', 'Цикл'], ['intelligence', 'График'],
    ['community', ''], ['projects', ''], ['reading', 'Том I'], ['reading', 'Слово'],
  ]
  const unique = new Set()
  for (const [section, selected] of topics) {
    const ru = { section, selected, locale: 'ru' }
    const kk = { ...ru, locale: 'kk' }
    unique.add(topicFor(ru))
    // Some titles, e.g. Инженерия, are identical in both languages.
    assert.ok(guideTitle(ru).length && guideTitle(kk).length)
    const step = initialTurn(ru, '', 'plan')
    assert.notEqual(answerFor(ru, step), answerFor(kk, step))
    const stages = [step, nextTurn(step), nextTurn(nextTurn(step))]
    for (const locale of [ru, kk]) {
      const answers = stages.map(turn => answerFor(locale, turn))
      assert.match(answers[0], /\?/)
      assert.equal(new Set(answers).size, 3)
      assert.ok(answers.every(text => text.length > 25))
    }
    assert.equal(nextTurn(stages[2]).stage, 2)
  }
  assert.equal(unique.size, 15)
})

test('Guide: local intent classifier supports both languages, exercises and troubleshooting', () => {
  const pairs = [
    ['где пригодится', 'purpose'], ['как сделать сортировку?', 'plan'],
    ['что сломалось', 'diagnose'], ['КАК ОЦЕНИТЬ РЕЗУЛЬТАТ?', 'reflect'],
    ['неге маңызды', 'purpose'], ['нәтижені тексеру', 'reflect'],
    ['неге жұмыс істемейді', 'diagnose'], ['неден бастаймын', 'plan'],
  ]
  for (const [phrase, expected] of pairs) assert.equal(intentFor(phrase), expected, phrase)
})

test('Guide: changing the host section changes the help; issue and active tools matter', () => {
  const error = { ...context, issue: 'Нет связи', tools: ['Датчик', 'Логика'] }
  const first = initialTurn(error, 'Почему не работает?')
  assert.match(answerFor(error, first), /Нет связи.*сигнал/)
  assert.match(answerFor(error, nextTurn(first)), /Датчик, Логика/)
  assert.match(answerFor(reading, initialTurn(reading, 'Почему не работает?')), /глагол/)
  assert.equal(topicFor({ ...context, selected: 'Датчик' }, 'настройки плагина'), 'engineering')
  assert.equal(topicFor(reading, 'Где нужна запятая?'), 'language')
  assert.equal(topicFor({ ...context, section: 'lunar', selected: 'Конструктор' }), 'assembly')
})

test('Guide: independent writing is protected in RU/KK even if a model is installed', async () => {
  for (const [locale, phrase, match] of [
    ['ru', 'Напиши отзыв за меня', /Какая деталь текста/],
    ['kk', 'Пікір жазып бер', /өзіңсің/],
  ]) {
    let calls = 0
    const host = { ...reading, locale }
    const turn = initialTurn(host, phrase)
    const adapter = createGuideAdapter(async () => { calls++; return 'experiment' })
    assert.equal(await recommend(host, turn, adapter, new AbortController().signal), undefined)
    assert.equal(calls, 0)
    assert.deepEqual(movesFor(turn), ['question'])
    assert.match(answerFor(host, turn, 'experiment'), match)
  }
})

test('Guide: model boundary omits user and project text, rejects unknown output, respects cancellation', async () => {
  const host = { ...context, goal: 'SECRET-1', selected: 'SECRET-2', issue: 'SECRET-3', tools: ['SECRET-4'], project: 'SECRET-6', projectId: 'SECRET-7', selectionKind: 'SECRET-8' }
  const turn = initialTurn(host, 'SECRET-5', 'plan')
  const controller = new AbortController()
  const adapter = createGuideAdapter(async (request, signal) => {
    assert.strictEqual(signal, controller.signal)
    assert.doesNotMatch(request, /SECRET/)
    assert.match(request, /engineering/)
    return ' diagnose '
  })
  assert.equal(await recommend(host, turn, adapter, controller.signal), 'diagnose')
  const invalid = createGuideAdapter(async () => '<script>throw Error()</script>')
  assert.equal(await recommend(host, turn, invalid, controller.signal), undefined)
  const wrongStage = createGuideAdapter(async () => 'verify')
  assert.equal(await recommend(host, turn, wrongStage, controller.signal), undefined)
  controller.abort()
  assert.equal(await recommend(host, turn, adapter, controller.signal), undefined)
})

test('Guide: untrusted changes to model options cannot add an action', async () => {
  const turn = initialTurn(context, '', 'plan')
  const hostile = { async decide(request) { request.allowed.push('execute'); return 'execute' } }
  assert.equal(await recommend(context, turn, hostile, new AbortController().signal), undefined)
})

test('Guide: local speech only, no silent download or fallback to cloud', async () => {
  let installed = false
  class Engine {
    get processLocally() { return true }
    static available(options) {
      assert.deepEqual(options, { langs: ['kk-KZ'], processLocally: true })
      return installed ? 'available' : 'downloadable'
    }
    static install(options) {
      assert.equal(options.processLocally, true)
      installed = true
      return true
    }
  }
  assert.equal(await dictationStatus(undefined, 'ru-RU'), 'unavailable')
  assert.equal(await dictationStatus(class CloudOnly {}, 'ru-RU'), 'unavailable')
  assert.equal(await dictationStatus(Engine, 'kk-KZ'), 'downloadable')
  assert.equal(installed, false)
  assert.equal(await prepareDictation(Engine, 'kk-KZ'), 'available')
  assert.equal(installed, true)
  const voices = [{ lang: 'kk-KZ', localService: false }, { lang: 'ru_RU', localService: true }]
  assert.equal(localVoice(voices, 'kk-KZ'), undefined)
  assert.strictEqual(localVoice(voices, 'ru-RU'), voices[1])
})

test('Guide: fake speech API covers transcript, permission denial, cancellation, no stale events', () => {
  let active
  let aborted = 0
  class Engine {
    get processLocally() { return this.local }
    set processLocally(value) { this.local = value }
    start() {
      assert.equal(this.processLocally, true)
      assert.equal(this.lang, 'ru-RU')
      active = this
    }
    abort() { aborted++ }
  }
  const results = []
  const failures = []
  const begin = () => dictate(Engine, 'ru-RU', text => results.push(text), reason => failures.push(reason))
  begin()
  active.onresult({ results: [[{ transcript: '  Подскажи  ' }]] })
  assert.deepEqual(results, ['Подскажи'])
  begin()
  active.onerror({ error: 'not-allowed' })
  assert.deepEqual(failures, ['permission'])
  const stop = begin()
  const stale = active.onresult
  stop()
  stale({ results: [[{ transcript: 'не показывать' }]] })
  assert.equal(results.length, 1)
  assert.equal(aborted, 3)
})

test('Guide: outside questions and unverified features disclose the local boundary without guessing or calling a model', async () => {
  for (const [locale, prompts, scope] of [
    ['ru',['Какая температура на улице завтра?','Есть ли в BAĞYT редактор голограмм?'],/помогаю с BAĞYT.*не нашёл/i],
    ['kk',['Ертең далада неше градус болады?','BAĞYT ішінде голограмма редакторы бар ма?'],/BAĞYT бойынша.*таппадым/i],
  ]) {
    const context={ locale, section:'astro-research' }
    for(const question of prompts){
      const turn=initialTurn(context,question)
      assert.equal(turn.unverified,true)
      assert.match(answerFor(context,turn),scope)
      assert.deepEqual(movesFor(turn),['question'])
      assert.equal(await recommend(context,turn,createGuideAdapter(async()=>{assert.fail('No provider call for unverified facts')}),new AbortController().signal),undefined)
    }
    assert.equal(initialTurn(context,'','plan').unverified,undefined)
  }
})

test('Guide: optional provider failure produces no external recommendation and retains the grounded answer', async () => {
  const host={locale:'ru',section:'spatial',selectionKind:'sensor'}
  const turn=initialTurn(host,'','plan')
  const original=answerFor(host,turn)
  const failed=await recommend(host,turn,createGuideAdapter(async()=>{throw new Error('OFFLINE_TEST')}),new AbortController().signal)
  assert.equal(failed,undefined)
  assert.equal(answerFor(host,turn,failed),original)
})

test('an Android WebView is never asked about speech: the question closes the application', () => {
  const chrome = 'Mozilla/5.0 (Linux; Android 16; V2352) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36'
  const inside = 'Mozilla/5.0 (Linux; Android 16; V2352 Build/BP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/159.0.8154.107 Mobile Safari/537.36'
  assert.equal(androidWebView(inside), true)
  assert.equal(androidWebView(inside.replace('; wv', '')), true)
  assert.equal(androidWebView(chrome), false)
  assert.equal(androidWebView('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15'), false)
  class Engine {}
  const before = ['window', 'navigator'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)])
  const enter = agent => {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { isSecureContext: true, SpeechRecognition: Engine } })
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: agent } })
  }
  try {
    enter(inside); assert.equal(browserRecognition(), undefined)
    enter(chrome); assert.equal(browserRecognition(), Engine)
  } finally {
    for (const [name, was] of before) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name]
  }
})
