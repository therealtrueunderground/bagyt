import assert from 'node:assert/strict'
import test from 'node:test'
import {decodeProject, encodeProject, newToolProject, setProjectExtension} from '@bagyt/project-domain'
import {
  LUNAR_BOARD, LUNAR_COLORS, LUNAR_KINDS, LUNAR_LABELS, PART_LIMIT,
  addPart, emptyDesign, emptyLunarProject, inspectDesign, isLunarDesign, isLunarProject,
  movePart, paintPart, removePart, replaceDesign, replayRun, resetRun, rotatePart,
  starterDesign, startRun, stepRun,
  advanceFlight, flightSamples, replayFlight, resetFlight, startFlight,
} from '../src/lunar-model.ts'

const key = 'lunar-studio-v1'
const basic = () => addPart(addPart(emptyDesign(), 'dome', 4, 3), 'panel', 3, 4)
const moves = path => Array.from(path, c => ({R: 'right', D: 'down', L: 'left', U: 'up'})[c])
const win = 'RRRURRRUURRDDRRDRR'
const loop = 'RRRURRRUURRDDR' + 'LR'.repeat(3) + 'RDRR'

test('connected tiles only; a rejected edit cannot disturb undo or a previous snapshot', () => {
  const project = emptyLunarProject()
  assert.ok(isLunarProject(project))
  const shell = project.design
  assert.deepEqual(inspectDesign(shell).missing, ['dome', 'panel'])
  assert.throws(() => startRun(shell), RangeError)
  for (const kind of LUNAR_KINDS) assert.ok(LUNAR_LABELS[kind].ru && LUNAR_LABELS[kind].kk)
  for (const invalid of [
    removePart(shell, 'shell'), movePart(shell, 'shell', 4, 3),
    addPart(shell, 'shell', 4, 3), addPart(shell, 'dome', 3, 3),
    addPart(shell, 'dome', 4, 4), addPart(shell, 'panel', 4, 3.5),
    addPart(shell, 'lamp', 4, 3, 'unknown'), paintPart(shell, 'shell', ''),
  ]) assert.equal(invalid, shell)
  const design = starterDesign()
  const dome = design.parts.find(p => p.kind === 'dome')
  const lens = design.parts.find(p => p.kind === 'lens')
  assert.ok(isLunarDesign({parts: design.parts.toReversed()}))
  assert.equal(removePart(design, dome.id), design) // would strand the lens
  assert.equal(movePart(design, dome.id, 3, 3), design)
  assert.equal(movePart(design, lens.id, 5, 4), design)
  assert.equal(movePart(design, lens.id, 4, 2), design)
  const moved = movePart(design, lens.id, 5, 3)
  assert.notEqual(moved, design)
  assert.deepEqual([lens.x, lens.y], [4, 2])
  const smaller = removePart(moved, dome.id)
  assert.equal(smaller.parts.length, 5)
  const restored = addPart(smaller, 'dome', 4, 3)
  assert.ok(isLunarDesign(restored))
  assert.equal(restored.parts.at(-1).id, dome.id)
  let painted = paintPart(restored, 'shell', LUNAR_COLORS[2])
  assert.notEqual(painted.parts[0].color, restored.parts[0].color)
  for (const rotation of [1, 2, 3, 0]) {
    painted = rotatePart(painted, 'shell')
    assert.equal(painted.parts[0].rotation, rotation)
  }
  assert.deepEqual(project, emptyLunarProject())
})

test('fixed board vectors: walls, single-use pickups, last-turn arrival and a second route', () => {
  const design = basic()
  assert.deepEqual(inspectDesign(design), {ready: true, missing: [], charge: 18, bonus: 0})
  assert.equal(LUNAR_BOARD.length, 7)
  assert.ok(LUNAR_BOARD.every(row => row.length === 13))
  const first = startRun(design)
  assert.equal(stepRun(design, first, 'left'), first)
  assert.equal(stepRun(design, first, 'constructor'), first)
  const three = replayRun(design, moves('RRR'))
  assert.equal(stepRun(design, three, 'right'), three)
  assert.equal(stepRun(design, three, 'left').stars, 1)
  assert.deepEqual(three.collected, [41])
  const result = replayRun(design, moves(win))
  assert.deepEqual(result, {x: 12, y: 3, ticks: 18, charge: 5, score: 40, stars: 4,
    moves: moves(win), status: 'won', collected: [41, 30, 8, 35, 49]})
  assert.equal(stepRun(design, result, 'left'), result)
  const last = replayRun(design, moves('RRRURRRUURRRRDRRDD'))
  assert.deepEqual([last.status, last.charge, last.score], ['won', 0, 30])
  const south = replayRun(design, moves('DDRRRDRRUURRDRRRRRUU'))
  assert.deepEqual([south.status, south.ticks, south.charge], ['won', 20, 3])
  for (const path of ['L', 'RRRR', 'X', win + 'L', 'RL'.repeat(10)]) {
    assert.throws(() => replayRun(design, moves(path)), RangeError)
  }
})

test('the same manual choices can exhaust one design while another finishes', () => {
  const design = basic()
  const loss = replayRun(design, moves(loop.slice(0, -1)))
  assert.deepEqual([loss.status, loss.x, loss.y, loss.ticks, loss.charge, loss.score], ['empty', 11, 3, 23, 0, 40])
  assert.equal(stepRun(design, loss, 'right'), loss)
  const changed = addPart(addPart(design, 'box', 5, 4), 'lens', 4, 5)
  const won = replayRun(changed, moves(loop))
  assert.deepEqual([won.status, won.ticks, won.charge, won.stars, won.score], ['won', 24, 2, 4, 48])
  assert.equal(isLunarProject({version: 1, design, run: won}), false)
  assert.equal(isLunarProject({version: 1, design: changed, run: loss}), false)
  assert.equal(isLunarProject({version: 1, design: changed, run: won}), true)
})

test('v2 project preserves a terminal comparison, forecast and unfinished game across reopen', () => {
  const design = basic()
  const original = {version: 1, design, run: replayRun(design, moves(win)), forecast: 5}
  assert.equal(replaceDesign(original, design), original)
  const changed = replaceDesign(original, starterDesign())
  assert.equal(changed.forecast, null)
  assert.deepEqual(changed.previous, {design, run: original.run, forecast: 5})
  const current = {...changed, forecast: 0, run: replayRun(changed.design, moves('RRR'))}
  const doc = newToolProject('Ай', {[key]: current, other: {future: true}})
  const opened = decodeProject(encodeProject(doc)).extensions[key]
  assert.deepEqual(opened, current)
  assert.ok(isLunarProject(opened))
  const next = stepRun(opened.design, opened.run, 'up')
  assert.equal(next.ticks, 4)
  assert.deepEqual(opened, current)
  const restarted = resetRun(opened)
  assert.deepEqual(restarted, changed)
  const finished = {...current, run: replayRun(current.design, moves(win))}
  const again = resetRun(finished)
  assert.equal(again.previous.forecast, 0)
  assert.deepEqual(again.previous.design, finished.design)
  assert.ok(isLunarProject(again))
  const future = {...current, version: 2, futureRule: true}
  const unsupported = setProjectExtension(doc, key, future)
  assert.equal(isLunarProject(unsupported.extensions[key]), false)
  assert.deepEqual(setProjectExtension(unsupported, 'other', false).extensions[key], future)
})

test('corrupt, partial and future records cannot masquerade as known, replayable work', () => {
  const design = basic()
  const [shell, dome, panel] = design.parts
  for (const patch of [
    {x: -1}, {x: 9}, {x: 4.1}, {y: NaN}, {y: Infinity}, {rotation: 4}, {rotation: -1},
    {id: 'shell'}, {id: panel.id}, {id: 'p20'}, {color: '#broken'}, {kind: 'other'}, {future: 1},
    {x: 0, y: 0}, {x: 3, y: 4},
  ]) assert.equal(isLunarDesign({parts: [shell, {...dome, ...patch}, panel]}), false)
  for (const parts of [[], [dome], [{...shell, x: 3}], [shell, shell], Array(1), [shell, null]]) {
    assert.equal(isLunarDesign({parts}), false)
  }
  const run = replayRun(design, moves(win))
  const valid = {version: 1, design, run, forecast: 99, previous: {design, run}}
  assert.ok(isLunarProject(valid))
  for (const patch of [
    {future: 1}, {version: 2}, {design: {...design, future: 'x'}}, {design: emptyDesign()},
    {forecast: 100}, {forecast: -1}, {forecast: 0.5}, {forecast: '1'}, {forecast: undefined},
    {previous: {}}, {previous: {design, run: startRun(design)}}, {previous: {design, run, forecast: -1}},
    {previous: {design, run, extra: []}}, {previous: {design, run: {...run, score: 0}}},
  ]) assert.equal(isLunarProject({...valid, ...patch}), false)
  for (const patch of [
    {x: 11}, {y: 4}, {ticks: 19}, {charge: 6}, {score: 41}, {stars: 3}, {status: 'empty'},
    {moves: Array(18)}, {moves: moves(win + 'L')}, {moves: ['up', 'right', 'down']}, {moves: ['toString']},
    {moves: Array(80).fill('right')}, {collected: run.collected.toReversed()}, {collected: Array(5)}, {extra: 1},
  ]) assert.equal(isLunarProject({...valid, run: {...run, ...patch}}), false)
})

test('the full tile budget and both pickups still fit a bounded two-attempt record', () => {
  let design = basic()
  for (let y = 4; y < 9; y++) {
    for (let x = 4; x < 9; x++) design = addPart(design, 'box', x, y)
  }
  assert.equal(design.parts.length, PART_LIMIT)
  assert.equal(addPart(design, 'lamp', 2, 4), design)
  assert.equal(inspectDesign(design).charge, 69)
  const path = 'DDRRRUUURRRUURRDDR' + 'LR'.repeat(30) + 'L'
  const run = replayRun(design, moves(path))
  assert.deepEqual([run.ticks, run.charge, run.status], [79, 0, 'empty'])
  const record = {version: 1, design, run, previous: {design, run}}
  assert.ok(isLunarProject(record))
  assert.ok(JSON.stringify(record).length < 6000)
  assert.throws(() => replayRun(design, moves(path + 'R')), RangeError)
})

const right = {x: 1, y: 0, z: 0}, up = {x: 0, y: 1, z: 0}, forward = {x: 0, y: 0, z: 1}
const left = {...right, x: -1}, back = {...forward, z: -1}
function held(design, input, seconds, from = startFlight(design), hz = 60) {
  let s = from
  for (let i = 0; i < Math.round(seconds * hz); i++) s = advanceFlight(design, s, input, 1 / hz)
  return s
}

// Fixed hand-played controls. No goal lookup or course solver in the fixtures.
function threeBubbles(design) {
  let s = held(design, right, .75)
  s = held(design, up, .25, s)
  s = held(design, forward, 4, s)
  s = held(design, left, .75, s)
  return held(design, forward, 8, s)
}

test('continuous arcade controls: independent axes, normalized diagonals and no wall-clock jumps', () => {
  const design = basic()
  assert.throws(() => startFlight(emptyDesign()), RangeError)
  const initial = startFlight(design)
  for (const dt of [0, -1, NaN, Infinity, 1, 60]) assert.equal(advanceFlight(design, initial, forward, dt), initial)
  for (const input of [{x: 0, y: 0, z: 0}, {...forward, x: NaN}, {...right, y: Infinity}]) {
    assert.equal(advanceFlight(design, initial, input, .1), initial)
  }
  const diagonal = {x: 1, y: -1, z: 1}
  const s = held(design, diagonal, 1)
  assert.ok(s.x > 2 && s.y < -2 && s.z > 2)
  assert.ok(Math.abs(Math.hypot(s.x, s.y, s.z) - 4) < .001)
  assert.deepEqual([s.charge, s.elapsed, s.trace.length], [17, 1, 120])
  for (const hz of [10, 30, 120, 144]) assert.deepEqual(held(design, diagonal, 1, initial, hz), s)
  const flat = held(design, forward, 1)
  assert.deepEqual([flat.x, flat.y, flat.z], [0, 0, 4])
  assert.deepEqual(held(design, back, 1, flat).z, 0)
  const sprint = held(design, {...forward, boost: true}, 1)
  assert.deepEqual([sprint.z, sprint.charge], [6, 16])
  assert.deepEqual(initial, startFlight(design))
})

test('a straight move cannot win: soft patches only count once, empty charge stops the token', () => {
  const design = basic()
  const atPatch = held(design, forward, 3)
  assert.deepEqual([atPatch.z, atPatch.charge, atPatch.hits], [12, 12, [0]])
  const revisit = held(design, forward, .5, held(design, back, .5, atPatch))
  assert.deepEqual([revisit.z, revisit.charge, revisit.hits], [12, 11, [0]])
  const atEnd = held(design, forward, 12)
  assert.deepEqual([atEnd.z, atEnd.status, atEnd.goals], [48, 'playing', []])
  const empty = held(design, forward, 4, atEnd)
  assert.deepEqual([empty.elapsed, empty.charge, empty.status], [15, 0, 'empty'])
  assert.equal(advanceFlight(design, empty, left, .1), empty)
  assert.deepEqual(replayFlight(design, empty), empty)
})

test('manual 3D collection unlocks the finish; parts affect charge and score, not display timing', () => {
  const design = basic(), withParts = addPart(addPart(design, 'box', 5, 4), 'lamp', 4, 5)
  const win = threeBubbles(design), other = threeBubbles(withParts)
  assert.deepEqual([win.x, win.y, win.z, win.elapsed], [0, 1, 46 + 1 / 15, 796 / 60])
  assert.deepEqual([win.goals, win.hits, win.score, win.status], [[0, 1, 2], [], 30, 'won'])
  assert.equal(advanceFlight(design, win, back, .1), win)
  assert.deepEqual([other.score, other.status, other.trace, other.charge - win.charge], [36, 'won', win.trace, 3])
  assert.deepEqual(replayFlight(design, win), win)
  assert.deepEqual(replayFlight(design, win, .75), held(design, right, .75))
  const samples = flightSamples(design, win)
  assert.deepEqual(samples[0], {elapsed: 0, charge: 18, score: 0, goals: 0, hits: 0})
  assert.deepEqual(samples.at(-1), {elapsed: win.elapsed, charge: win.charge, score: 30, goals: 3, hits: 0})
  assert.ok(samples.slice(0, -1).every((s, i) => s.elapsed === i * .5))
})

test('old board records and new bounded flight traces both survive the real project codec', () => {
  const design = basic()
  const legacy = {version: 1, design, run: replayRun(design, moves(win)), forecast: 5}
  const completed = {...legacy, flight: threeBubbles(design), flightForecast: 4}
  assert.ok(isLunarProject(legacy) && isLunarProject(completed))
  const archived = resetFlight(completed)
  assert.deepEqual(archived.previousFlight, {design, flight: completed.flight, forecast: 4})
  assert.deepEqual([archived.run, archived.forecast, archived.flight, archived.flightForecast], [legacy.run, 5, null, null])
  const changed = replaceDesign(completed, starterDesign())
  assert.deepEqual(changed.previousFlight, archived.previousFlight)
  assert.equal(changed.previous.run, legacy.run)
  assert.equal(changed.flight, null)
  const partial = advanceFlight(changed.design, held(changed.design, right, 1), up, 1 / 120)
  const project = {...changed, flight: partial, flightForecast: 0}
  const saved = decodeProject(encodeProject(newToolProject('Ай', {[key]: project}))).extensions[key]
  assert.ok(isLunarProject(saved))
  assert.deepEqual(saved, project)
  assert.deepEqual(replayFlight(saved.design, saved.flight), partial)
  assert.deepEqual(advanceFlight(saved.design, saved.flight, up, 1 / 120),
    advanceFlight(saved.design, held(changed.design, right, 1), up, 1 / 60))
  assert.deepEqual(resetFlight(saved).previousFlight, archived.previousFlight)
})

test('version, frame, input trace, finished comparison, design and score cannot be forged on import', () => {
  const design = basic(), flight = threeBubbles(design)
  const valid = {version: 1, design, run: null, flight, previousFlight: {design, flight}}
  assert.ok(isLunarProject(valid))
  for (const patch of [
    {version: 2}, {x: 5}, {z: 47}, {y: -3}, {yaw: 1}, {pitch: 2}, {elapsed: 12},
    {goals: [0, 1, 4]}, {hits: [0]}, {score: 1000}, {charge: 0}, {status: 'playing'},
    {trace: '??' + flight.trace.slice(2)}, {trace: '__' + flight.trace.slice(2)},
    {trace: flight.trace + 'AA', elapsed: flight.elapsed + 1 / 60},
    {trace: 'A', elapsed: 1 / 120}, {trace: 'A'.repeat(8282), elapsed: 8282 / 120},
    {frame: NaN}, {frame: .5}, {frame: -1}, {future: true},
  ]) assert.equal(isLunarProject({...valid, flight: {...flight, ...patch}}), false)
  for (const patch of [
    {flight: undefined}, {design: starterDesign()}, {flightForecast: 100}, {flightForecast: -1},
    {previousFlight: {design, flight: startFlight(design)}}, {previousFlight: {design, flight, forecast: 100}},
    {previousFlight: {design, flight, future: true}}, {previousFlight: {design, flight: {...flight, score: 0}}},
  ]) assert.equal(isLunarProject({...valid, ...patch}), false)
})

test('longest legal arcade replay is bounded even with two attempts', () => {
  let design = basic()
  for (let y = 4; y < 9; y++) {
    for (let x = 4; x < 9; x++) design = addPart(design, 'box', x, y)
  }
  const flight = held(design, right, 70, startFlight(design), 10)
  assert.deepEqual([flight.status, flight.x, flight.elapsed, flight.trace.length], ['empty', 6, 69, 8280])
  const project = {version: 1, design, run: null, flight, previousFlight: {design, flight}}
  assert.ok(isLunarProject(project))
  assert.ok(JSON.stringify(project).length < 22000)
})

test('editor rejection preserves active games; an accepted edit leaves the entire undo snapshot intact', () => {
  const design = starterDesign()
  const project = {version: 1, design, run: replayRun(design, moves('RR')), forecast: 8,
    flight: held(design, up, 1), flightForecast: 5}
  const original = structuredClone(project)
  const dome = design.parts.find(part => part.kind === 'dome')
  assert.equal(replaceDesign(project, removePart(design, dome.id)), project)
  const changed = replaceDesign(project, addPart(design, 'lamp', 6, 4))
  assert.notEqual(changed.design, project.design)
  assert.deepEqual([changed.run, changed.forecast, changed.flight, changed.flightForecast],
    [null, null, null, null])
  assert.ok(isLunarProject(changed))
  assert.deepEqual(project, original)
  assert.ok(isLunarProject(project))
})
