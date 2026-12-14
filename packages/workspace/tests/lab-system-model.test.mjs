import assert from 'node:assert/strict'
import test from 'node:test'
import {
  circuit, decodeLibrary, findKit, fx, guardedSave, joinError, newRule, part, predict, template, trace, train, validData,
} from '../src/lab-system-model.ts'

const create = (kind = 'line') => template(kind, 1, 'QA')
const trail = p => trace(p).steps.filter(s => s.event === 'bin').map(s => s.branch).join('')
const archive = p => JSON.stringify({ version: 1, projects: [p], active: p.id })
const join = (p, from, output, to, input) => {
  const wire = { from, output, to, input }
  assert.equal(joinError(p, wire), null)
  p.wires.push(wire)
}

test('sorter changes behavior at the exact equality boundary, including on replay', () => {
  const p = create()
  assert.equal(trail(p), 'BAAA')
  p.program.rules[0].op = 'gt'
  assert.equal(trail(p), 'BBAB')
  const restored = decodeLibrary(archive(p))
  assert.deepEqual(restored.projects[0], p)
  assert.deepEqual(trace(restored.projects[0]), trace(p))
})

test('conditions, bounded loops and f(x) control the same physical route', () => {
  const p = create()
  p.program.rules.push({ ...newRule(), threshold: 7, op: 'lt' })
  p.program.times = 2
  assert.equal(trail(p), 'BABABABA')
  p.program.rules[1].join = 'or'
  assert.equal(trail(p), 'AAAAAAAA')
  p.program.rules = [{ ...newRule(), signal: 'f', op: 'gt', threshold: 51 }]
  p.program.square = true
  assert.equal(fx(p.program, 5), 51)
  assert.equal(trail(p), 'BBABBBAB')
  p.program.reverse = true
  assert.equal(trail(p), 'AABAAABA')
})

test('empty project supports a different hand-wired system and reports gaps', () => {
  const p = create('empty')
  assert.equal(trace(p).error, 'empty')
  p.parts.push(part('source', 1, 0, 0), part('bin', 2, 1, 0))
  assert.equal(trace(p).error, 'missing')
  join(p, 1, 'out', 2, 'in')
  assert.equal(trace(p).steps.filter(s => s.bin === 2).length, 4)
  p.parts[1].value = 2
  assert.equal(trace(p).error, 'full')
  assert.equal(trace(p).fault, 2)
})

test('typed connections refuse invalid ports, duplicate occupancy and logic loops', () => {
  const p = create()
  const error = (from, output, to, input) => joinError(p, { from, output, to, input })
  assert.equal(error(3, 'value', 4, 'test'), 'ports')
  assert.equal(error(3, 'out', 4, 'in'), 'taken')
  p.parts.push(part('not', 7, 0, 0), part('not', 8, 1, 0))
  join(p, 7, 'result', 8, 'a')
  assert.equal(error(8, 'result', 7, 'a'), 'cycle')
  assert.equal(error(7, 'constructor', 8, 'constructor'), 'ports')
})

test('a real switch interrupts the ideal lamp and motor return paths', () => {
  const p = create('circuit')
  const lamp = p.parts[2], motor = p.parts[3]
  assert.equal(circuit(p, lamp).current, 0.25)
  assert.equal(circuit(p, motor).current, 0.5)
  lamp.value *= 2
  assert.equal(circuit(p, lamp).current, 0.125)
  p.parts[1].value = 0
  assert.equal(circuit(p, lamp).current, 0)
  assert.equal(circuit(p, motor).current, 0)
  p.parts[1].value = 1
  p.wires = p.wires.filter(w => w.from !== motor.id)
  assert.equal(circuit(p, motor).current, 0)
  assert.ok(decodeLibrary(archive(p)))
})

test('motor drives a conveyor; the gate can override the algorithm and stop the line', () => {
  const p = create()
  p.parts.push(part('battery', 7, 0, 0), part('motor', 8, 1, 0), part('switch', 9, 2, 0),
    part('compare', 10, 0, 2), part('and', 11, 1, 2), part('not', 12, 2, 2))
  join(p, 7, 'pos', 9, 'v')
  join(p, 9, 'out', 8, 'v')
  join(p, 8, 'back', 7, 'neg')
  join(p, 8, 'drive', 2, 'drive')
  join(p, 3, 'value', 10, 'x')
  join(p, 10, 'result', 11, 'a')
  join(p, 8, 'drive', 11, 'b')
  join(p, 11, 'result', 12, 'a')
  join(p, 12, 'result', 4, 'test')
  assert.equal(trail(p), 'ABBB')
  p.parts[8].value = 0
  assert.equal(trace(p).error, 'stopped')
  assert.ok(decodeLibrary(archive(p)))
})

test('classification is fitted from labels; changing examples changes decisions', () => {
  const p = create()
  p.program.rules = [{ ...newRule(), signal: 'ml' }]
  assert.equal(trace(p).error, 'untrained')
  p.model = train(p.samples)
  assert.deepEqual(p.model, { a: 7, b: 2 })
  assert.equal(predict(p.model, 4.5), true)
  assert.equal(trail(p), 'BAAA')
  p.samples = p.samples.map(s => ({ ...s, a: !s.a }))
  p.model = train(p.samples)
  assert.equal(trail(p), 'ABBB')
  assert.equal(train([{ x: 2, a: true }, { x: 2, a: false }]), null)
  assert.equal(train([{ x: 1, a: true }, { x: 3, a: true }]), null)
})

test('a package preset binds by exact version and controls the live loop', () => {
  const p = create()
  const kit = {
    packageId: 'local.qa', componentId: 'twice', version: '1.0.0',
    primitive: 'loop', title: { ru: 'Дважды', kk: 'Екі рет' }, defaults: { times: 2 },
  }
  const loop = part('loop', 7, 0, 0, kit)
  p.parts.push(loop)
  join(p, 7, 'cycles', 1, 'cycles')
  p.program.times = 5
  assert.equal(trail(p), 'BAAABAAA')
  const restored = decodeLibrary(archive(p)).projects[0].parts[6]
  assert.equal(findKit(restored, [kit]), kit)
  assert.equal(findKit(restored, [{ ...kit, version: '2.0.0' }]), undefined)
  assert.equal(findKit(restored, []), undefined)
})

test('damaged and incompatible saves are rejected without coercion', () => {
  assert.equal(decodeLibrary('{'), null)
  assert.equal(decodeLibrary('{"version":2}'), null)
  for (const damage of [
    p => { p.parts[1].kind = 'constructor' },
    p => { p.parts[0].value = 0 },
    p => { p.parts[0].col = p.parts[1].col },
    p => { p.wires[0].from = 999 },
    p => { p.program.times = 999 },
    p => { p.data = [100] },
    p => { p.model = { a: 1, b: 0 } },
    p => { p.program.rules[0].op = 'invalid' },
  ]) {
    const p = create()
    damage(p)
    assert.equal(decodeLibrary(archive(p)), null)
  }
  assert.equal(validData([]), false)
  assert.equal(validData([1.3]), false)
  assert.equal(validData([0, 99]), true)
})

test('active project and replay positions survive reload; invalid metadata is rejected', () => {
  const projects = [create(), template('circuit', 8, 'second')]
  const state = { version: 1, projects, active: 8, positions: { 1: 24, 8: 2 } }
  assert.deepEqual(decodeLibrary(JSON.stringify(state)), state)
  for (const positions of ['bad', null, { 9: 3 }, { 8: -4 }, { 8: '2' }]) {
    assert.equal(decodeLibrary(JSON.stringify({ ...state, positions })), null)
  }
})

test('guarded save preserves damaged records and detects stale concurrent writers', async () => {
  const before = archive(create())
  const a = archive(create('circuit')), b = archive(create('empty'))
  let raw = '{', writes = 0
  const store = { get: async () => raw, set: async (_, value) => { raw = value; writes++ } }
  assert.equal(await guardedSave(store, 'test', raw, a), 'conflict')
  assert.equal(writes, 0)
  raw = before
  let queue = Promise.resolve()
  const lock = write => (queue = queue.then(write))
  assert.deepEqual(await Promise.all([guardedSave(store, 'test', before, a, lock),
    guardedSave(store, 'test', before, b, lock)]), ['saved', 'conflict'])
  assert.equal(raw, a)
  assert.equal(writes, 1)
  await assert.rejects(guardedSave(store, 'test', a, '{'))
  assert.equal(raw, a)
})
