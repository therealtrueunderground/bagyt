import assert from 'node:assert/strict'
import test from 'node:test'
import {decodeProject, encodeProject, newToolProject, setProjectExtension} from '@bagyt/project-domain'
import {
  LUNAR_BOARD, LUNAR_COLORS, LUNAR_KINDS, LUNAR_LABELS, PART_LIMIT,
  addPart, emptyDesign, emptyLunarProject, inspectDesign, isLunarDesign, isLunarProject,
  movePart, paintPart, removePart, replaceDesign, replayRun, resetRun, rotatePart,
  starterDesign, startRun, stepRun,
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
