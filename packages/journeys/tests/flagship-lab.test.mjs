import test from 'node:test'
import assert from 'node:assert/strict'
import { assemble, initialLab, isLabReplay, isLabView, observe, points } from '../src/flagship-lab-model.ts'

const trial = initialLab.current
const original = trial.ports

test('camera counts the same synthetic field, including the exact detection threshold', () => {
  const count = (point, exposure) => observe({ ...trial, point, exposure }).result
  // Four light levels of at least eight; three below two. The 24 points
  // are not a claim about any real city, exposure or number of stars.
  assert.equal(count('city', 1), 4)
  assert.equal(count('mountain', 1), 21)
  assert.equal(count('mountain', 4), 24)
  assert.equal(count('city', 4), count('steppe', 1))
  for (let exposure = 1; exposure <= 8; exposure++) {
    const counts = points.map(p => count(p, exposure))
    assert.deepEqual(counts, [...counts].sort((a, b) => a - b))
    for (const p of points) {
      const result = observe({ ...trial, point: p, exposure })
      assert.equal(result.result, result.stars.length)
      assert.ok(result.stars.every(s => s[2] >= result.floor))
      if (exposure > 1) assert.ok(result.result >= count(p, exposure - 1))
    }
  }
})

test('assembly preserves prior observations, occupied sockets swap, no duplicate devices', () => {
  const snapshot = structuredClone(trial)
  const installed = assemble(original, 2, { type: 'install', sensor: 'clock' })
  assert.equal(assemble(installed, 3, { type: 'install', sensor: 'clock' }), installed)
  assert.equal(assemble(installed, 2, { type: 'install', sensor: 'camera' }), installed)
  const swapped = assemble(installed, 0, { type: 'move', to: 1 })
  assert.deepEqual(swapped, [original[1], original[0], installed[2], null])
  const moved = assemble(swapped, 1, { type: 'move', to: 3 })
  assert.equal(moved[1], null)
  assert.equal(observe({ ...trial, ports: moved }).result, observe(trial).result)
  for (const type of ['toggle', 'remove']) {
    const disabled = observe({ ...trial, ports: assemble(moved, 3, { type }) })
    assert.equal(disabled.missing, 'camera')
    assert.equal(disabled.result, null)
  }
  assert.deepEqual(trial, snapshot)
})

test('missing detectors and faint channels do not create a zero or fabricated result', () => {
  const color = { ...trial, question: 'color' }
  assert.equal(observe(color).missing, 'spectrometer')
  const ports = assemble(original, 1, { type: 'toggle' })
  const incomplete = observe({ ...color, ports })
  assert.equal(incomplete.result, null)
  assert.deepEqual(incomplete.samples, [7, null])
  const full = observe({ ...color, ports, exposure: 4 })
  assert.deepEqual(full.samples, [7, 4])
  assert.equal(full.result, 3)
  assert.equal(observe({ ...color, ports: assemble(ports, 0, { type: 'remove' }), exposure: 4 }).result, 3)
  const variation = { ...trial, question: 'variation' }
  assert.equal(observe(variation).missing, 'clock')
  const timed = { ...variation, ports: assemble(original, 2, { type: 'install', sensor: 'clock' }) }
  assert.equal(observe(timed).result, null)
  const variable = observe({ ...timed, point: 'steppe' })
  assert.deepEqual(variable.samples, [10, 7, 4, 7, 10, 7, 4, 7, 10])
  assert.equal(variable.result, 6)
})

test('prediction does not determine the answer; strict replay and tab formats cannot be mixed', () => {
  const current = { ...trial, point: 'mountain', forecast: 0 }
  const replay = { version: 1, current, reference: trial, conclusion: 'Жұлдыз көбірек көрінеді.' }
  assert.ok(isLabReplay(JSON.parse(JSON.stringify(replay))))
  assert.equal(observe(current).result, observe({ ...current, forecast: 24 }).result)
  assert.ok(isLabView(initialLab))
  assert.equal(isLabView(replay), false)
  assert.equal(isLabReplay(initialLab), false)
  for (const bad of [null, {}, { ...replay, version: 2 }, { ...replay, unknown: 0 },
    { ...replay, conclusion: 'x'.repeat(241) }, { ...replay, conclusion: '\ud800' },
    { ...replay, reference: { ...trial, extra: true } }]) assert.equal(isLabReplay(bad), false)
  for (const patch of [
    { point: 'unknown' }, { question: 'future' }, { forecast: 25 }, { forecast: -1 }, { forecast: 3.5 },
    { exposure: 0 }, { exposure: 1.5 }, { exposure: NaN }, { exposure: 9 },
    { ports: [original[0], original[0], null, null] }, { ports: [original[0]] },
    { ports: [{ ...original[0], extra: true }, null, null, null] },
    { ports: [{ sensor: 'unknown', connected: true }, null, null, null] },
  ]) {
    const invalid = { ...current, ...patch }
    assert.equal(isLabReplay({ ...replay, current: invalid }), false)
    assert.equal(isLabView({ ...initialLab, current: invalid }), false)
  }
  const detached = { ...current, ports: assemble(original, 0, { type: 'remove' }) }
  assert.ok(isLabView({ ...initialLab, current: detached }))
  assert.equal(isLabView({ ...initialLab, current: detached, measured: true }), false)
  assert.equal(isLabReplay({ ...replay, current: detached }), false)
})
