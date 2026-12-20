import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import {
  assess, emptyShelf, explain, makeBook, maxBookBytes, parseBook, position,
  readShelf, readingProgressBackup, taskPrompt, tasks, toc, unpack, findPassages, readingLines,
} from '../packages/workspace/src/readingCore.ts'

const bytes = source => new TextEncoder().encode(source)
const demo = () => ({
  format: 'bagyt.reading/1', title: 'Письма', language: 'ru',
  chapters: [{ title: 'Вступление', text: 'Жили три сестры.' }, { title: 'Финал', text: 'Они написали книгу.' }],
})

test('plain UTF-8 imports preserve chapter boundaries, lines and headings', () => {
  const pack = parseBook('Поезд.txt', bytes('\uFEFFТом 1\r\nЧасть первая\r\nI.\r\nТекст А.\r\n\r\nТекст Б.\r\nII.\r\nТекст В.'), 'ru')
  assert.equal(pack.chapters.length, 2)
  assert.equal(pack.chapters[1].title, 'Том 1 · Часть первая · II.')
  assert.equal(pack.chapters[0].text, 'Текст А.\n\nТекст Б.')
  const kk = parseBook('Әңгіме.md', bytes('1-тарау\nАшық күн.\n2-тарау\nЖаңбыр жауды.'), 'kk')
  assert.equal(kk.language, 'kk')
  assert.equal(kk.chapters.length, 2)
  assert.equal(kk.chapters[0].title, '1-тарау')
  assert.equal(kk.title, 'Әңгіме')
})

test('JSON accepts only data: script, source URL and extra fields never join the package', () => {
  const malicious = { ...demo(), src: 'https://example.invalid', execute: 'bad()' }
  malicious.chapters[0].onclick = 'bad()'
  malicious.chapters[0].text = '<script>alert(1)</script>'
  const pack = parseBook('story.json', bytes(JSON.stringify(malicious)), 'kk')
  assert.equal(pack.language, 'ru')
  assert.equal(pack.execute, undefined)
  assert.equal(pack.src, undefined)
  assert.equal(pack.chapters[0].onclick, undefined)
  assert.equal(pack.chapters[0].text, '<script>alert(1)</script>')
  assert.equal(makeBook(pack, 'local-1').track, 'personal')
})

test('wrong type, malformed JSON, blank text, invalid UTF-8 and oversized material are rejected', () => {
  assert.throws(() => parseBook('a.pdf', bytes('hello'), 'ru'), /extension/)
  assert.throws(() => parseBook('a.txt', new Uint8Array([0xff,0xfc]), 'ru'), /encoding/)
  assert.throws(() => parseBook('b.txt', bytes('abc\0'), 'ru'), /encoding/)
  assert.throws(() => parseBook('a.txt', bytes('\t\n'), 'ru'), /blank/)
  assert.throws(() => parseBook('a.txt', new Uint8Array(maxBookBytes + 1), 'ru'), /large/)
  assert.throws(() => parseBook('b.json', bytes('{['), 'ru'), /format/)
  assert.throws(() => unpack({ ...demo(), format: 'unknown' }), /format/)
  assert.throws(() => unpack({ ...demo(), chapters: [{ title: 'A', text: ' ' }] }), /blank/)
  assert.throws(() => unpack({ ...demo(), chapters: Array(3001).fill(demo().chapters[0]) }), /format/)
})

test('pagination preserves long words, emoji and chapter starts; positions clamp to valid pages', () => {
  const pack = demo()
  pack.chapters[0].text = 'а'.repeat(1249) + '🌕' + 'б'.repeat(1301)
  const book = makeBook(pack, 'local-test')
  assert.deepEqual(toc(book), [{ index: 0, heading: 'Вступление' }, { index: 3, heading: 'Финал' }])
  assert.equal(book.pages.filter(p => p.chapter === 0).map(p => p.text).join(''), pack.chapters[0].text)
  assert.ok(book.pages.every(p => !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(p.text)))
  assert.equal(position(book, -3), 0)
  assert.equal(position(book, 900), 3)
  assert.equal(position(book, NaN), 0)
})

test('library round-trip: independent note, bookmark, chapter position, language, appearance and custom track', () => {
  const shelf = emptyShelf()
  shelf.imports.push({ id: 'local-1', title: 'Алма', author: '', language: 'kk', track: 'school' })
  shelf.progress['local-1'] = { index: 1, notes: { 1: 'Ой.' }, bookmarks: [1] }
  shelf.progress.tolstoy = { index: 1203, notes: { 5: 'Диалог' }, bookmarks: [5] }
  shelf.progress['tolstoy-scene'] = { index: 0, notes: {}, bookmarks: [] }
  shelf.recent = 'local-1'
  shelf.fontSize = 24
  shelf.paper = 'warm'
  assert.deepEqual(readShelf(JSON.stringify(shelf)), shelf)
  assert.deepEqual(readShelf(null), emptyShelf())
  assert.throws(() => readShelf('not-a-shelf'))
  assert.throws(() => readShelf('{"progress":{"__proto__":{"index":0,"notes":{},"bookmarks":[]}},"imports":[]}'), /shelf/)
})

test('closed language checks give another attempt before revealing explanations; glossary is local', () => {
  for (const [task, answer] of [['grammar', 'Прошедшее.'], ['punctuation', ','], ['lexicon', '«Напротив»']]) {
    assert.equal(assess(task, 'не знаю', '', true, 'ru').kind, 'retry')
    assert.equal(assess(task, answer, '', true, 'ru').kind, 'correct')
  }
  assert.equal(assess('punctuation', 'үтір', '', true, 'kk').kind, 'correct')
  assert.match(explain('«Пиесы»', 'ru'), /пьеса/)
  assert.match(explain('ПРЕИСПОЛНЕНА.', 'kk'), /сезімге/)
  assert.equal(explain('неизвестное', 'ru'), undefined)
  for (const task of tasks) assert.notEqual(taskPrompt(task, true, 'ru'), taskPrompt(task, true, 'kk'))
})

test('open feedback detects copies and unsupported quotations; never claims to grade interpretation', () => {
  const source = 'На берегу ветер шевелил белые паруса.'
  assert.equal(assess('rephrase', source, source, false, 'ru').kind, 'retry')
  assert.equal(assess('evidence', 'Автор создаёт настроение с помощью «сильной грозы».', source, false, 'ru').kind, 'retry')
  assert.equal(assess('evidence', 'Слова «белые паруса» помогают представить вид у берега.', source, false, 'ru').kind, 'review')
  assert.equal(assess('main', 'Ветер!', source, false, 'ru').kind, 'retry')
  assert.equal(assess('character', 'Я вижу героя, который далеко уходит от дома.', source, false, 'ru').kind, 'review')
})

test('pinned Wikisource corpus: 360 chapters including the epilogue; pagination loses no prose', async () => {
  const chapters = []
  const counts = []
  for (const n of [1,2,3,4,5]) {
    const chunk = await import('../packages/workspace/src/reading-corpus-' + n + '.ts')
    const part = JSON.parse(gunzipSync(Buffer.from(chunk.default, 'base64')).toString('utf8'))
    counts.push(part.length)
    chapters.push(...part)
  }
  assert.deepEqual(counts, [65, 98, 95, 74, 28])
  const original = unpack({ format: 'bagyt.reading/1', language: 'ru', title: 'Война и мир', chapters })
  const book = makeBook(original, 'tolstoy', 'parasat')
  assert.equal(toc(book).length, 360)
  assert.match(book.pages[0].text, /Eh bien/)
  assert.match(book.pages.at(-1).heading, /Эпилог/)
  assert.match(book.pages.at(-1).text, /нами зависимость/)
  assert.ok(book.pages.every(p => p.text.length > 0 && p.text.length <= 1250))
  const compact = pieces => pieces.map(p => p.text.replace(/\s+/gu, '')).join('')
  assert.ok(compact(book.pages) === compact(chapters))
  const hits = findPassages(book, 'князь Василий говорил всегда ЛЕНИВО')
  assert.ok(hits.hits.length > 0)
  const found = hits.hits[0]
  assert.equal(book.pages[found.index].chapter, 0)
  assert.ok(readingLines(book.pages[found.index].text, found.index, found).some(line => line.match.includes('Василий')))
  const end = findPassages(book, 'нами зависимость')
  assert.ok(end.hits.some(hit => hit.index === book.pages.length - 1))
})

test('old shelves get typography defaults without losing progress or accepting arbitrary CSS', () => {
  const old = { imports: [], recent: 'tolstoy', paper: 'warm', fontSize: 24,
    progress: { tolstoy: { index: 52, bookmarks: [52], notes: { 52: 'Про князя.' } } } }
  assert.deepEqual(readShelf(JSON.stringify(old)), { ...old, measure: 64, lineHeight: 1.72 })
  const custom = { ...old, lineHeight: 1.9, measure: 44 }
  assert.deepEqual(readShelf(JSON.stringify(custom)), custom)
  assert.deepEqual(readShelf(JSON.stringify({ ...old, lineHeight: 10000, measure: '1ch;background:red' })),
    { ...old, measure: 64, lineHeight: 1.72 })
})

test('literal search: ё, mixed case, Kazakh, punctuation, cross-page phrases and chapter safety', () => {
  const book = { pages: [
    { text: 'Это ещё (10+4).*? [часов] до\nдома. Была', chapter: 0 },
    { text: 'зима, снег.\nҚазақша сөз.', chapter: 0 },
    { text: 'С нового листа.', chapter: 1 },
  ] }
  assert.equal(findPassages(book, 'ЕЩЕ').hits.length, 1)
  assert.equal(findPassages(book, '(10+4).*? [часов]').hits.length, 1)
  assert.equal(findPassages(book, 'СнеГ. Қазақша').hits.length, 1)
  assert.equal(findPassages(book, 'сөз. с нового').hits.length, 0)
  assert.equal(findPassages(book, '.*').hits.length, 1)
  assert.equal(findPassages(book, '\\').hits.length, 0)
  assert.equal(findPassages(book, '  ').hits.length, 0)
  const result = findPassages(book, 'была ЗИМА')
  assert.equal(result.hits.length, 1)
  const [hit] = result.hits
  assert.equal(hit.index, 0)
  assert.equal(hit.continuation, 4)
  for (const [index, page] of book.pages.entries()) {
    const parts = readingLines(page.text, index, hit)
    assert.equal(parts.map(p => p.before + p.match + p.after).join('\n'), page.text)
    assert.equal(parts.map(p => p.match).join(''), ['Была', 'зима', ''][index])
  }
})

test('long result lists have stable forward cursors and no duplicated pages', () => {
  const repeated = { pages: Array.from({ length: 58 }, (_, chapter) => ({ chapter, text: 'Жизнь, жизнь!' })) }
  const first = findPassages(repeated, 'жизнь')
  const second = findPassages(repeated, 'жизнь', first.moreFrom)
  const third = findPassages(repeated, 'жизнь', second.moreFrom)
  assert.deepEqual([first.hits.length, second.hits.length, third.hits.length], [24, 24, 10])
  assert.deepEqual([first.moreFrom, second.moreFrom, third.moreFrom], [24, 48, null])
  assert.deepEqual([...first.hits, ...second.hits, ...third.hits].map(hit => hit.index),
    Array.from({ length: 58 }, (_, i) => i))
})

test('local semantic cues recognise alternate openings and swapped roles, but do not grade interpretations', () => {
  const selection = 'Князь Василий говорил всегда лениво, как актер говорит роль старой пиесы. Анна Павловна Шерер, напротив, несмотря на свои сорок лет, была преисполнена оживления и порывов.'
  const first = assess('rephrase', 'Василий спокоен и говорит неохотно, а Анна полна энергии.', selection, false, 'ru')
  const second = assess('rephrase', 'Князь тянет слова вяло, зато хозяйка взволнована.', selection, false, 'ru')
  const kk = assess('rephrase', 'Князь баяу сөйлейді, ал Анна жігерлі әрі ширақ.', selection, false, 'kk')
  assert.equal(first.kind, 'review')
  assert.equal(second.kind, 'review')
  assert.match(first.text, /два разных/)
  assert.match(second.text, /два разных/)
  assert.match(kk.text, /екі түрлі/)
  assert.match(assess('rephrase', 'Василий полон энергии, а Анна вяло говорит.', selection, false, 'ru').text, /поменялись/)
  assert.match(assess('main', 'Анна испытывает прилив восторга при встрече с гостем.', selection, false, 'ru').text, /контраст/)
  assert.doesNotMatch(assess('main', 'Герои гуляют в парке и говорят о погоде.', 'Он и она.', false, 'ru').text, /княз|Анн/)
  assert.match(explain('«Как заведённые часы»', 'ru'), /автоматически/)
  assert.match(explain('eh BIEN!', 'kk'), /Французша/)
})

test('invalid text surrogates are refused, valid Kazakh letters and emoji round-trip', () => {
  const bad = { ...demo(), chapters: [{ title: 'I', text: 'broken\ud800' }] }
  assert.throws(() => parseBook('broken.json', bytes(JSON.stringify(bad)), 'ru'), /encoding/)
  const input = 'Ә Ғ Қ Ң Ө Ұ Ү Һ І 🌗'
  assert.equal(parseBook('Өлең.txt', bytes(input), 'kk').chapters[0].text, input)
})

test('reading backup distinguishes source and working notes without aliases or book content', () => {
  const saved=emptyShelf()
  saved.progress['letter-ru']={index:1,bookmarks:[1],notes:{1:'Первый текст'}}
  saved.imports.push({id:'local-format',title:'Личная копия',author:'Не нужен в выгрузке',language:'kk-KZ',track:'personal',localFormat:'epub'})
  const working=structuredClone(saved)
  working.progress['letter-ru'].notes[1]='Другой текст'
  const portable=readingProgressBackup(saved,working,{bookId:'letter-ru',title:'Сюжет',index:1,heading:'Вторая страница',text:'Не записано'})
  working.progress['letter-ru'].notes[1]='Поздняя правка'
  saved.progress['letter-ru'].bookmarks.push(2)
  assert.deepEqual(portable.saved.progress['letter-ru'],{index:1,bookmarks:[1],notes:{1:'Первый текст'}})
  assert.equal(portable.working.progress['letter-ru'].notes[1],'Другой текст')
  assert.equal(portable.draft.text,'Не записано')
  assert.deepEqual(portable.saved.books,[{id:'local-format',title:'Личная копия',language:'kk-KZ',localFormat:'epub'}])
})
test('corrupt note and bookmark records are not silently filtered before a future save', () => {
  const shelf=emptyShelf()
  shelf.progress['letter-ru']={index:0,bookmarks:[0],notes:{0:'Допустимая заметка',1:123}}
  assert.throws(()=>readShelf(JSON.stringify(shelf)),/shelf-note/)
  shelf.progress['letter-ru']={index:0,bookmarks:[0,-2],notes:{0:'Допустимая заметка'}}
  assert.throws(()=>readShelf(JSON.stringify(shelf)),/shelf-bookmark/)
})
