// Run against the production TypeScript using Node >=22.18.
import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, setProjectExtension, decodeProject, encodeProject, MAX_PROJECT_BYTES, MAX_ITEMS } from '../../packages/project-domain/src/index.ts'

const seed = 0xBA6712
function generator() {
  let state = seed
  return n => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5
    return (state >>> 0) % n
  }
}
const kinds = ['plant', 'bench', 'table', 'display']
const box = { id: 'a', kind: 'table', label: 'Үстел', x: 0, y: 0, width: 1, depth: 2 }
const room = { width: 640, depth: 420 }
const base = { v: 1, id: 'plan', title: 'Қала', room, items: [box] }
const plain = JSON.stringify(base)
const opaque = '{ "archive": [9007199254740993,1.012345678901234567890,-1e-320, "ө\\\" } ]", true, null] }'
function documentWith(raw) {
  return '{"exten\\u0073ions" :\n ' + raw + ', ' + plain.slice(1)
}
function rejected(input, label) {
  assert.throws(() => decodeProject(input), error =>
    error instanceof SyntaxError || (error instanceof TypeError && /^Invalid project: /.test(error.message)), label)
}

test('byte and shape limits: exact, one beyond, multi-byte, edge contact', () => {
  assert.equal(MAX_ITEMS, 256)
  assert.equal(MAX_PROJECT_BYTES, 1024 * 1024)
  const filled = pad => ({ ...base, extensions: { pad } })
  const n = MAX_PROJECT_BYTES - Buffer.byteLength(JSON.stringify(filled('')))
  const padding = 'ә'.repeat(Math.floor(n / 2)) + 'x'.repeat(n % 2)
  const exact = JSON.stringify(filled(padding))
  assert.equal(Buffer.byteLength(exact), MAX_PROJECT_BYTES)
  assert.equal(encodeProject(decodeProject(exact)), exact)
  rejected(JSON.stringify(filled(padding + '!')), '1 byte above; still below 1M JS code units')
  assert.throws(() => encodeProject(filled(padding + '!')), /file size/)
  const items = Array.from({ length: MAX_ITEMS }, (_, i) =>
    ({ ...box, id: String(i), x: i, y: 418, kind: kinds[i % 4] }))
  const atLimit = { ...base, id: 'a'.repeat(96), title: '🌿'.repeat(60), items }
  assert.deepEqual(decodeProject(JSON.stringify(atLimit)), atLimit)
  for (const change of [
    { items: [...items, box] }, { items: [box, box] }, { title: atLimit.title + 'a' },
    { id: atLimit.id + 'a' }, { items: [{ ...box, y: 419 }] }, { items: [{ ...box, x: 640 }] },
    { room: { ...room, width: 100001 } }, { items: [{ ...box, label: 'Ә'.repeat(121) }] }
  ]) rejected(JSON.stringify({ ...atLimit, ...change }), Object.keys(change)[0])
  const huge = { ...base, room: { width: 100000, depth: 100000 }, items: [{ ...box, x: 99999, y: 99998 }] }
  assert.deepEqual(decodeProject(JSON.stringify(huge)), huge)
})

test('bounded corruption corpus: escapes, duplicate members, truncation and future versions', t => {
  const roll = generator()
  const inputs = [
    documentWith('{"k":0,"\\u006b":1}'), documentWith('{"x":[{"k":1,"k":2}]}'),
    documentWith('{"bad":{"constructor":1}}'), documentWith('{"bad":"\\udfff"}'),
    documentWith('{"n":1e999}'), documentWith('{"a":' + '['.repeat(2048) + ']'.repeat(2048) + '}'),
    plain.replace('"v":1', '"v":2'), plain.replace('"v":1', '"v":2,"\\u0076":1'),
    plain.replace('"x":0', '"x":1e-500'), plain.replace('"width":1,', '"width":1.000000000000001,'),
    plain.replace('"x":0', '"x":-0'), plain.replace('"room"', '"unknown"'),
    plain.replace('"width":640', '"width":640,"wid\\u0074h":640'),
    documentWith(opaque).replace('"x":0', '"x":0.00000000000000000000000001'),
    '{}', '[]', 'null', plain + plain, plain + '\u0000'
  ]
  inputs.forEach((raw, i) => rejected(raw, 'corpus ' + i))
  const original = documentWith(opaque)
  for (let i = 0; i < original.length; i++) rejected(original.slice(0, i), 'cut ' + i)
  // Substitutions may still be valid, e.g. a letter in the title. For accepted
  // cases require the full JSON semantics to survive, then canonical stability.
  let accepted = 0
  const alphabet = ['[', '}', ' ', '\n', '\u0000', '"', '\\', ',', ':', '-', '0', '1', 'я', '9', 'ү']
  for (let i = 0; i < 2000; i++) {
    const k = roll(original.length)
    const mutant = original.slice(0,k) + alphabet[roll(alphabet.length)] + original.slice(k+1)
    let parsed
    try { parsed = decodeProject(mutant) }
    catch (e) {
      if (e instanceof SyntaxError || (e instanceof TypeError && e.message.startsWith('Invalid project: '))) continue
      throw e
    }
    accepted++
    const packed = encodeProject(parsed)
    assert.deepEqual(JSON.parse(packed), JSON.parse(mutant), 'mutant ' + i)
    assert.equal(encodeProject(decodeProject(packed)), packed)
  }
  assert.ok(accepted > 0 && accepted < 2000)
  t.diagnostic(JSON.stringify({ seed, corpus: inputs.length, cuts: original.length, mutations: 2000, accepted }))
})

test('reference edits preserve history and opaque bytes even after rejection', t => {
  const roll = generator()
  let project = decodeProject(documentWith(opaque))
  let model = JSON.parse(documentWith(opaque))
  const history = []
  let valid = 0
  for (let i = 0; i < 1200; i++) {
    const next = structuredClone(model)
    const list = next.items
    const index = roll(Math.max(1, list.length))
    const a = list[index]
    let command
    const type = !a ? 0 : roll(5)
    if (type === 0) {
      const item = { ...box, id: 'i-' + i, kind: kinds[roll(4)], width: roll(95)+1, depth: roll(95)+1 }
      command = { type: 'add', item }
      list.push({ ...item })
    } else if (type === 1) {
      const x = roll(room.width + 40) - 20, y = roll(room.depth + 40) - 20
      command = { type: 'move', id: a.id, x, y }
      a.x = x; a.y = y
    } else if (type === 2) {
      command = { type: 'rotate', id: a.id }
      ;[a.width, a.depth] = [a.depth, a.width]
    } else if (type === 3) {
      command = { type: 'remove', id: a.id }
      list.splice(index, 1)
    } else {
      next.title = roll(6) ? 'Көрме № ' + i : '   '
      command = { type: 'title', title: next.title }
    }
    const allowed = next.title.trim() !== '' && list.length <= 256 &&
      list.every(b => b.x >= 0 && b.y >= 0 && room.width - b.x >= b.width && room.depth - b.y >= b.depth)
    history.push([project, encodeProject(project)])
    if (!allowed) {
      assert.throws(() => apply(project, command), /Invalid project:/, 'step ' + i)
      continue
    }
    const updated = apply(project, command)
    if (command.type === 'add') command.item.label = 'later mutation'
    const text = encodeProject(updated)
    assert.ok(text.includes(opaque), 'verbatim extension at step ' + i)
    assert.deepEqual(JSON.parse(text), next, 'step ' + i)
    project = i % 11 === 0 ? decodeProject(text) : updated
    model = next
    valid++
  }
  for (const [p, original] of history.reverse()) assert.equal(encodeProject(p), original)
  assert.ok(valid > 0 && valid < history.length)
  t.diagnostic(JSON.stringify({ seed, commands: history.length, valid, rejected: history.length - valid }))
})

test('known artifact replacement preserves foreign member source spans and old revision', t => {
  const roll = generator()
  const field = 'exhibit-evidence-v1'
  const left = '"предыдущий" : {"exhibit-evidence-v1":[true,"}, [", "1\\\"2"],"z":9007199254740993}'
  const right = '"x\\\"y": [ 0.0000000000000000000000123456789, -1e-404, 6.02e+23, null, [] ]'
  const values = ['null', 'true', '-1e-100', '" [ ,} ] "', opaque]
  for (let i = 0; i < 300; i++) {
    const fields = [left, right]
    // Include insertion and replacement of an escaped key in first/middle/last position.
    if (i % 4 !== 3) fields.splice(i % 4, 0, '"exhibit-\\u0065vidence-v1" : ' + values[roll(values.length)] + '\t')
    const original = decodeProject(documentWith('{\n' + fields.join(' ,\n') + '\n}'))
    const before = encodeProject(original)
    const value = { text: 'Қала, "алдымен" }[ ' + i, sources: ['copy', 'diary'], confirmed: false }
    const updated = setProjectExtension(original, field, value)
    const output = encodeProject(updated)
    assert.equal(encodeProject(original), before)
    assert.deepEqual(decodeProject(output).extensions[field], value)
    for (const token of [left, right]) assert.ok(output.includes(token), 'opaque member ' + i)
    assert.equal(encodeProject(setProjectExtension(updated, field, value)), output)
  }
  t.diagnostic('300 deterministic insert/replace cases')
})
