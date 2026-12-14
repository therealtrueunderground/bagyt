import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COMMUNITY_FORMAT, COMMUNITY_MAX_BYTES, COMMUNITY_MAX_INSTALLED, OFFICIAL_KITS, PRIMITIVES,
  PackageError, activeComponents, changeInstalled, encodeInstalled, exportPackage, packageKey, parseInstalled,
  parsePackage, preset, validatePackage,
} from '../src/community-schema.ts'
import { findKit, kinds, part, settings } from '../src/lab-system-model.ts'

const own = () => ({
  format: COMMUNITY_FORMAT, api: 1, id: 'local.class-belt', version: '1.0.0',
  title: {ru: 'Лента для класса', kk: 'Сыныпқа арналған таспа'},
  description: {ru: 'Сравнение скоростей.', kk: 'Жылдамдықты салыстыру.'},
  components: [{...preset('conveyor'), componentId: 'belt', defaults: {speed: 3}}],
})
const install = (state, manifest) => changeInstalled(state, {type: 'install', manifest})
const rejects = (run, code) =>
  assert.throws(run, e => e instanceof PackageError && e.code === code, 'Expected PackageError: ' + code)

test('official kits run through the same importer and cover the complete host palette', () => {
  assert.deepEqual(OFFICIAL_KITS.map(p => p.id), ['bagyt.conveyor', 'bagyt.electronics', 'bagyt.logic-data'])
  const state = OFFICIAL_KITS.reduce((s, kit) => install(s, parsePackage(exportPackage(kit))), [])
  const components = activeComponents(parseInstalled(encodeInstalled(state)))
  assert.deepEqual(components.map(c => c.primitive).sort(), [...kinds].sort())
  for (const c of components) {
    const p = PRIMITIVES[c.primitive].parameter
    const host = settings[c.primitive]
    assert.equal(p?.key, host?.key)
    if (typeof p?.value === 'number') {
      assert.equal(p.min, host.min)
      assert.equal(p.max, host.max)
    }
    const node = part(c.primitive, 1, 0, 0, c)
    assert.equal(findKit(node, components), c)
    assert.equal(node.value, p ? Number(p.value) : 0)
    assert.ok(c.title.ru && c.title.kk)
  }
})

test('successive writes match the last persisted snapshot across install, toggle, remove and restore', () => {
  let state = []
  let storage = null
  const commit = action => {
    const latest = parseInstalled(storage)
    assert.equal(encodeInstalled(latest), encodeInstalled(state), 'same data must not report a concurrent update')
    state = changeInstalled(latest, action)
    storage = encodeInstalled(state)
    assert.equal(encodeInstalled(parseInstalled(storage)), storage, 'canonical after read')
  }
  for (const manifest of OFFICIAL_KITS) commit({type: 'install', manifest})
  assert.equal(activeComponents(state).length, 15)
  const key = packageKey(OFFICIAL_KITS[1])
  commit({type: 'toggle', key})
  assert.equal(activeComponents(state).length, 11)
  commit({type: 'toggle', key})
  assert.equal(activeComponents(state).length, 15)
  const manifest = own()
  commit({type: 'install', manifest})
  const backup = exportPackage(manifest)
  commit({type: 'remove', key: packageKey(manifest)})
  commit({type: 'install', manifest: parsePackage(backup)})
  assert.equal(activeComponents(parseInstalled(storage)).length, 16)
  const legacy = JSON.stringify({schema: 1, installed: state.map(({manifest, enabled}) => ({manifest, enabled}))})
  assert.equal(encodeInstalled(parseInstalled(legacy)), storage)
  assert.notEqual(encodeInstalled(changeInstalled(state, {type: 'toggle', key})), storage)
})

test('one local preset can be reused and restored by exact version without changing existing projects', () => {
  const pkg = own()
  const key = packageKey(pkg)
  const installed = install([], parsePackage(exportPackage(pkg)))
  const [kit] = activeComponents(installed)
  const a = part('conveyor', 1, 0, 0, kit)
  const b = part('conveyor', 2, 1, 0, kit)
  a.value = 1
  assert.equal(b.value, 3)
  const disabled = changeInstalled(installed, {type: 'toggle', key})
  assert.equal(activeComponents(disabled).length, 0)
  assert.equal(findKit(a, activeComponents(disabled)), undefined)
  const updated = own()
  updated.version = '1.0.1'
  updated.components[0].defaults.speed = 2
  const versions = install(disabled, updated)
  assert.equal(findKit(b, activeComponents(versions)), undefined)
  const enabled = changeInstalled(versions, {type: 'toggle', key})
  assert.equal(findKit(b, activeComponents(enabled)).defaults.speed, 3)
  const removed = changeInstalled(enabled, {type: 'remove', key})
  assert.equal(findKit(b, activeComponents(removed)), undefined)
  const restored = install(parseInstalled(encodeInstalled(removed)), parsePackage(exportPackage(pkg)))
  assert.equal(findKit(a, activeComponents(restored)).version, '1.0.0')
  assert.equal(a.value, 1)
  assert.equal(b.value, 3)
})

test('same release is idempotent; altered releases and official-looking impostors cannot replace data', () => {
  const original = install([], own())
  const snapshot = encodeInstalled(original)
  assert.deepEqual(install(original, own()), original)
  const changed = own()
  changed.components[0].defaults.speed = 1
  rejects(() => install(original, changed), 'conflict')
  rejects(() => install(original, {...changed, id: 'bagyt.conveyor'}), 'reserved')
  rejects(() => install(original, {...changed, id: 'bagyt.example'}), 'reserved')
  assert.equal(encodeInstalled(original), snapshot)
  const [copy] = activeComponents(original)
  copy.title.ru = 'Новая метка'
  copy.defaults.speed = 2
  assert.equal(encodeInstalled(original), snapshot)
})

test('reject invalid capabilities, structure, versions, ranges and localized labels', () => {
  const invalid = [
    [p => {p.api = 2}, 'unsupported'],
    [p => {p.format = 'other'}, 'unsupported'],
    [p => {p.id = '../local.x'}, 'id'],
    [p => {p.version = '01.0.0'}, 'version'],
    [p => {p.entry = 'module.js'}, 'fields'],
    [p => {p.components[0].ports = []}, 'fields'],
    [p => {p.components[0].primitive = 'constructor'}, 'primitive'],
    [p => {p.components[0].componentId = 'prototype'}, 'id'],
    [p => {p.components[0].defaults.speed = -1}, 'params'],
    [p => {p.components[0].defaults.speed = 3.1}, 'params'],
    [p => {p.components[0].defaults.speed = '3'}, 'params'],
    [p => {p.components[0].defaults.speed = true}, 'params'],
    [p => {p.components[0].defaults = {}}, 'fields'],
    [p => {p.components = []}, 'components'],
    [p => {p.components.push({...p.components[0]})}, 'components'],
    [p => {p.components = Array(25).fill(p.components[0])}, 'components'],
    [p => {p.components[0].title.kk = ' '}, 'text'],
    [p => {p.description.ru = '<b>Лента</b>'}, 'text'],
    [p => {p.title.kk = 'https://example.invalid/'}, 'text'],
    [p => {p.title.ru = 'А'.repeat(65)}, 'text'],
  ]
  for (const [alter, code] of invalid) {
    const p = own()
    alter(p)
    rejects(() => parsePackage(JSON.stringify(p)), code)
  }
  rejects(() => validatePackage({...own(), components: [{...preset('switch'), defaults: {closed: 1}}]}), 'params')
})

test('reject ambiguous JSON and over-budget input before installing', () => {
  const source = JSON.stringify(own())
  rejects(() => parsePackage('{'), 'syntax')
  rejects(() => parsePackage(' '.repeat(COMMUNITY_MAX_BYTES) + source), 'size')
  rejects(() => parsePackage('Ж'.repeat(COMMUNITY_MAX_BYTES / 2 + 1)), 'size')
  rejects(() => parsePackage('['.repeat(13) + ']'.repeat(13)), 'size')
  rejects(() => parsePackage(source.replace('"api":1', '"api":2,"api":1')), 'fields')
  rejects(() => parsePackage(source.replace('"api":1', '"api":2,"\\u0061pi":1')), 'fields')
  rejects(() => parsePackage(source.replace('"speed":3', '"__proto__":{},"speed":3')), 'fields')
  const ok = own()
  ok.title.ru = 'Проект «Лента»: "A [1]"'
  assert.deepEqual(parsePackage(exportPackage(ok)), ok)
})

test('damaged, duplicate and overfull catalogs are never silently replaced', () => {
  assert.deepEqual(parseInstalled(null), [])
  rejects(() => parseInstalled(''), 'syntax')
  rejects(() => parseInstalled('{"schema":2,"installed":[]}'), 'corrupt')
  const state = install([], own())
  rejects(() => parseInstalled(encodeInstalled([...state, ...state])), 'corrupt')
  const full = Array.from({length: COMMUNITY_MAX_INSTALLED}, (_, index) =>
    ({enabled: true, manifest: {...own(), id: 'local.kit-' + index}}))
  assert.equal(parseInstalled(encodeInstalled(full)).length, COMMUNITY_MAX_INSTALLED)
  rejects(() => install(full, own()), 'limit')
  rejects(() => changeInstalled(state, {type: 'remove', key: 'local.missing@1.0.0'}), 'missing')
})
