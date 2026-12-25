import test from 'node:test'
import assert from 'node:assert/strict'
import { copy, counts, promise } from '../src/content.ts'
import { editorBase, editorLink, pageFrom, pageLink, pages } from '../src/links.ts'
import { courses } from '../../../packages/workspace/src/learning-catalog.mjs'
import { shiftIds, LINE } from '../../../packages/workspace/src/shift-model.ts'
import { hm, rows } from '../../../packages/workspace/src/shift-list.ts'

test('the first page counts the courses, lessons and tasks that really exist', () => {
  const lessons = courses.flatMap(course => course.modules ? course.modules.flatMap(part => part.lessons) : course.lessons)
  assert.deepEqual(counts, { courses: courses.length, lessons: lessons.length, tasks: lessons.reduce((sum, lesson) => sum + lesson.tasks.length, 0) })
})

test('the words of the first page agree with its numbers', () => {
  const said = (n, one, few, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many}`
  const expected = [said(counts.courses, 'курс', 'курса', 'курсов'), said(counts.lessons, 'короткий урок', 'коротких урока', 'коротких уроков'), said(counts.tasks, 'задание', 'задания', 'заданий')].join(', ')
  assert.equal(promise.ru.slice(0, promise.ru.indexOf('.')), expected)
})

test('the shift told on the first page follows the rules of the real one', () => {
  // Two readings, then one repair: 14:20, 14:26, 14:32 and 18 minutes to spare.
  const { from, minutes } = rows.line, found = 2 * LINE.measure, works = found + LINE.repair
  assert.deepEqual([from, from + found, from + works].map(hm), ['14:20', '14:26', '14:32'])
  assert.deepEqual([minutes, minutes - found, minutes - works], [30, 24, 18]); assert.equal(hm(from + minutes), '14:50')
})

test('every shift is one press away, every direction has an address and both languages', () => {
  for (const id of shiftIds) {
    assert.equal(new URL(editorLink(undefined, 'kk', 'shift/' + id)).hash, '#shift/' + id)
    const row = rows[id]; assert.ok(row.next.length >= 3, id)
    for (const way of row.next) { assert.match(way.href, /^(?:https:\/\/|#)/); for (const text of [way.name, way.note]) assert.ok(text.ru.trim() && text.kk.trim()) }
    for (const text of [row.news, row.place, row.role]) assert.ok(text.ru.trim() && text.kk.trim())
  }
  assert.equal(editorLink(undefined, 'ru', 'shift/unknown'), null)
})

test('the same site works in a folder of somebody else\'s address', () => {
  const at = '/bagyt/', origin = 'https://name.github.io'
  for (const page of pages) {
    const url = new URL(pageLink(page, 'kk', 'guide', at), origin)
    assert.ok(url.pathname.startsWith(at)); assert.equal(pageFrom(url.pathname, at), page); assert.equal(pageFrom(url.pathname + 'index.html', at), page)
  }
  assert.equal(pageFrom('/bagyt', at), 'home')
  for (const path of ['/', '/other/', '/downloads/', '/bagytfake/', '/bagyt/unknown/']) assert.equal(pageFrom(path, at), 'missing', path)
  const app = editorBase('name.github.io', './app/', undefined, origin, at)
  assert.equal(app, origin + '/bagyt/app/')
  assert.equal(editorLink(app, 'ru', 'shift/line', false, undefined, undefined, origin), origin + '/bagyt/app/?lang=ru#shift/line')
  assert.equal(editorBase('127.0.0.1', './app/', undefined, 'http://127.0.0.1:5000', '/'), 'http://127.0.0.1:5000/app/')
  // Never an address of a different page, never plain http outside this computer, never a path that somebody typed.
  for (const wrong of [undefined, '', 'https://other.example', 'http://name.github.io', origin + '/bagyt/']) assert.equal(editorBase('name.github.io', './app/', undefined, wrong, at), '', String(wrong))
  for (const path of ['/a/b/app/', '/../app/', '/Bagyt App/app/', '/bagyt/app', '/bagyt/app/x/']) assert.equal(editorLink(origin + path, 'ru', 'home', false, undefined, undefined, origin), path === '/../app/' ? origin + '/app/?lang=ru#home' : null, path)
})

test('the site no longer calls itself a preview and speaks both languages about privacy', () => {
  for (const lang of ['ru', 'kk']) for (const text of [copy[lang].notice, copy[lang].privacy, copy[lang].title]) assert.ok(text.trim())
  assert.doesNotMatch(JSON.stringify(copy), /Предварительная версия|Алдын ала нұсқа|вымышленные данные/)
})
