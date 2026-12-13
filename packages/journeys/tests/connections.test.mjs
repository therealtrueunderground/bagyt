import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copy, entries, entryForQuery, paths, routeOrder, searchTerms, scaleExample } from '../src/copy.ts'
import { matches } from '../src/model.ts'
import { related, startingPoint, parseFocus } from '../src/connections.ts'

test('links use authored entry and path identifiers, never arbitrary query content', () => {
  const parse = s => parseFocus(s,entries,paths)
  for (const entry of entries) for (const path of paths) {
    const value = parse(entry+':'+path)
    assert.deepEqual(value, {entry,path})
    for(const text of Object.values(copy)) assert.ok(text.starts[value.entry].links[value.path].why)
  }
  for (const s of [null,0,{},'goal:print:redirect','topic:unknown','toString:guide','subject:constructor','__proto__:guide','profession:guide ']) {
    assert.equal(parse(s), undefined)
  }
})

test('both locales traverse the same connected graph with distinct explanations in each language', () => {
  for (const lang of ['kk','ru']) {
    const seen = new Set(['guide'])
    for (const p of seen) {
      const links = related(p,lang)
      assert.ok(links.length >= 2, p)
      assert.equal(new Set(links.map(x=>x.path)).size, links.length)
      for (const {path,reason} of links) {
        assert.notEqual(path,p)
        assert.ok(paths.includes(path))
        assert.ok(related(path,lang).some(x=>x.path===p && x.reason===reason))
        assert.notEqual(related(p,lang==='kk'?'ru':'kk').find(x=>x.path===path).reason,reason)
        assert.ok(reason && copy[lang].routes[path].action)
        seen.add(path)
      }
    }
    assert.deepEqual([...seen].sort(), [...paths].sort())
  }
})

test('three starting points serve different activities, not different permissions', () => {
  assert.deepEqual(startingPoint('guided'),{entry:'interest',path:'nature'})
  assert.deepEqual(startingPoint('compare'),{entry:'interest',path:'guide'})
  assert.deepEqual(startingPoint('studio'),{entry:'goal',path:'print'})
  for(const mode of ['guided','compare','studio']) {
    const {entry} = startingPoint(mode)
    assert.deepEqual([...routeOrder[entry]].sort(),[...paths].sort())
  }
})

test('find only authored links for a school example and shared field source', () => {
  const find = q => paths.filter(p => matches(q,searchTerms.get(p))).sort()
  assert.equal(scaleExample.country,'KZ')
  assert.equal(scaleExample.year,2022)
  assert.match(scaleExample.source,/^https:\/\/uba\.edu\.kz\//)
  for(const q of ['6 класс','6-сынып','6 сынып математика','математика 6 класс']) {
    assert.equal(entryForQuery(q),'topic',q)
    assert.deepEqual(find(q),['workshop'],q)
  }
  for(const q of ['5 класс','7 сынып','6 класс история']) assert.deepEqual(find(q),[])
  for(const q of ['Шарын','Чарын','шатқал','КАНЬОН']) assert.deepEqual(find(q),['guide','nature','print'])
})
