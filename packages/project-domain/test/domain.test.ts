import { strict as assert } from 'node:assert'
import test from 'node:test'
import { analyze, apply, decodeProject, encodeProject, floorIntersection, MAX_ITEMS, MAX_PROJECT_BYTES, newProject, planObjects, planRoute, planRugs, type Item, type Project, type Rug } from '../src/index.ts'

const initial = newProject('Көрме • Экспозиция', 'show')
const canonical = encodeProject(initial)

const rug: Rug = {id:'rug-1', kind:'rug', label:'Кілем', x:0, y:0, width:640, depth:420}

test('flat coverings: obstacle envelopes unchanged, walk through a rug, never through furniture', () => {
  const covered = apply(initial, {type:'add', item:rug})
  assert.deepEqual(covered.items, initial.items)
  assert.deepEqual(planObjects(covered), [rug, ...initial.items])
  assert.deepEqual(analyze(covered), analyze(initial))
  assert.deepEqual(planRoute(covered, 60), planRoute(initial, 60))
  assert.equal(planRoute(covered, 60).status, 'found')
  const collide = apply(covered, {type:'move', id:'display-1', x:110, y:170})
  assert.deepEqual(analyze(collide).overlaps, [['table-1','display-1']])
  assert.throws(() => apply(covered, {type:'add', item:rug}), /duplicate item/)
  assert.throws(() => apply(covered, {type:'add', item:{...rug,kind:'plant'}}), /duplicate item/)
  assert.throws(() => apply(covered, {type:'add', item:{...rug,id:'table-1'}}), /duplicate item/)
  assert.throws(() => apply(covered, {type:'rotate', id:rug.id}), /outside room/)
  assert.throws(() => apply(covered, {type:'room', width:639, depth:420}), /outside room/)
  assert.throws(() => apply(covered, {type:'move', id:rug.id,x:1,y:0}), /outside room/)
  assert.throws(() => apply(covered, {type:'resize', id:'table-1',width:641,depth:20}), /outside room/)
  const smaller = apply(covered, {type:'resize',id:rug.id,width:140,depth:60})
  const rotated = apply(smaller, {type:'rotate',id:rug.id})
  const placed = apply(rotated, {type:'move',id:rug.id,x:580,y:280})
  const bumped = apply(placed, {type:'resize',id:'table-1',width:310,depth:50})
  assert.equal(bumped.items[0].width, 310)
  assert.deepEqual(planRugs(decodeProject(encodeProject(bumped))), [{...rug,x:580,y:280,width:60,depth:140}])
  assert.deepEqual(planRugs(apply(bumped, {type:'remove',id:rug.id})), [])
  assert.deepEqual(planRugs(covered), [rug])
  assert.equal(encodeProject(initial), canonical)
  assert.throws(() => decodeProject(JSON.stringify({...initial, items:[rug]})), /kind/)
})

test('opaque siblings, unfamiliar rug blocks and out-of-room older edits are never overwritten', () => {
  const future = '"other":{ "integer":9007199254740993, "z":[] }'
  const raw = (block:string) => '{"extensions":{'+future+',"plan-rugs-v1":'+block+'},'+canonical.slice(1)
  const restored = decodeProject(raw(JSON.stringify([rug])))
  assert(encodeProject(apply(restored,{type:'resize', id:rug.id, width:420, depth:170})).includes(future))
  for (const block of ['null','{}','[null]',JSON.stringify([{...rug, extra:1}]),
    JSON.stringify([{...rug, id:'table-1'}]), JSON.stringify([{...rug, width:641}]),
    JSON.stringify([rug]).replace('"x":0','"x":1e-500')]) {
    const stored = decodeProject(raw(block))
    assert.equal(planRugs(stored), null)
    assert.throws(() => apply(stored, {type:'add', item:rug}))
    assert.throws(() => apply(stored, {type:'remove', id:rug.id}))
    assert(encodeProject(apply(stored, {type:'move', id:'table-1', x:9, y:11})).includes(future+',"plan-rugs-v1":'+block))
  }
})

test('resize validates exact bounds without moving or dropping objects', () => {
  const expanded = apply(initial, { type:'room', width:780, depth:480 })
  assert.deepEqual(expanded.room, { width:780, depth:480 })
  assert.deepEqual(expanded.items, initial.items)
  assert.deepEqual(decodeProject(encodeProject(expanded)), expanded)
  assert.throws(() => apply(initial, { type:'room', width:489, depth:420 }), /outside room/)
  assert.throws(() => apply(initial, { type:'room', width:640, depth:NaN }), /centimetres/)
  assert.equal(encodeProject(initial), canonical)
})

test('commands create snapshots, rotation keeps anchor, edits can be undone by reference', () => {
  const [table] = initial.items
  const rotated = apply(initial, { type: 'rotate', id: table.id })
  assert.deepEqual(rotated.items[0], { ...table, width: table.depth, depth: table.width })
  assert.deepEqual(apply(rotated, { type: 'rotate', id: table.id }), initial)
  const changed = apply(rotated, { type: 'title', title: 'Аула' })
  const added = { ...table, id: 'third', x: 0, y: 0 }
  const three = apply(changed, { type: 'add', item: added })
  added.label = 'Other'
  assert.equal(three.items[2].label, table.label)
  assert.deepEqual(apply(three, { type: 'remove', id: 'third' }), changed)
  assert.equal(encodeProject(initial), canonical)
  assert.equal(analyze(initial).rightPassage, 150)
  assert.equal(analyze({ ...initial, items: [] }).rightPassage, 640)
})

test('legal contact is not overlap; 1 cm intersection is detected', () => {
  const [a, b] = initial.items
  const move = (x: number) => apply(initial, { type: 'move', id: b.id, x, y: a.y })
  assert.deepEqual(analyze(move(a.x + a.width)).overlaps, [])
  assert.deepEqual(analyze(move(a.x + a.width - 1)).overlaps, [[a.id, b.id]])
  assert.equal(analyze(move(initial.room.width - b.width)).rightPassage, 0)
  assert.throws(() => move(initial.room.width - b.width + 1))
  assert.throws(() => apply(move(1), { type: 'add', item: b }))
  assert.throws(() => apply(initial, { type: 'remove', id: 'gone' }))
  const atBottom = apply(initial, { type: 'move', id: a.id, x: 0, y: initial.room.depth - a.depth })
  assert.throws(() => apply(atBottom, { type: 'rotate', id: a.id }))
})

test('quarter-turn: exact shared floor area, legal touching and immutable failed rotation', () => {
  const [desk, stand] = initial.items
  const flush = apply(initial, { type:'move', id:stand.id, x:180, y:250 })
  assert.equal(floorIntersection(flush.items[0], flush.items[1]), null)
  const turned = apply(flush, { type:'rotate', id:desk.id })
  const [a,b] = turned.items
  assert.deepEqual(floorIntersection(a,b), { x:180, y:250, width:10, depth:40 })
  assert.deepEqual(analyze(turned).overlaps, [[a.id,b.id]])
  const edge = apply(turned, { type:'move', id:b.id, x:190, y:250 })
  assert.deepEqual(analyze(edge).overlaps, [])
  const corner = apply(edge, { type:'move', id:b.id, x:190, y:330 })
  assert.deepEqual(analyze(corner).overlaps, [])
  const wall = apply(corner, { type:'move', id:a.id, x:560, y:260 })
  const saved = encodeProject(wall)
  assert.throws(() => apply(wall, { type:'rotate', id:a.id }), /outside room/)
  assert.equal(encodeProject(wall), saved)
  assert.deepEqual(decodeProject(encodeProject(turned)), turned)
})

test('deterministic geometry fuzz against an independent 1 cm occupancy grid', () => {
  let seed = 42
  const roll = (bound: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % bound)
  for (let run = 0; run < 250; run++) {
    const width = 24
    const depth = 16
    const items: Item[] = Array.from({ length: roll(18) }, (_, i) => ({
      id: 'i' + i, kind: 'plant', label: 'Гүл',
      x: roll(width - 5), y: roll(depth - 5), width: 1 + roll(6), depth: 1 + roll(6),
    }))
    const project: Project = { ...initial, room: { width, depth }, items }
    const occupied = (item: Item) => {
      const cells = new Set<number>()
      for (let row = item.y; row < item.y + item.depth; row++)
        for (let col = item.x; col < item.x + item.width; col++) cells.add(row * width + col)
      return cells
    }
    const cells = items.map(occupied)
    const expected = []
    for (const [i, a] of items.entries()) {
      for (const [j, b] of items.entries()) {
        if (i >= j) continue
        const shared = Array.from(cells[i]).filter(index => cells[j].has(index))
        const box = floorIntersection(a, b)
        assert.deepEqual(box ? [...occupied({...a,...box})] : [], shared)
        if (shared.length) expected.push([a.id, b.id])
      }
    }
    const strip = Math.min(width, ...cells.flatMap(set => [...set].map(index => width - 1 - index % width)))
    assert.deepEqual(analyze(project), { overlaps: expected, rightPassage: strip })
    assert.deepEqual(decodeProject(encodeProject(project)), project)
  }
})

test('unknown extensions survive round trips verbatim despite high precision, escapes and nested braces', () => {
  const bytes = '{ "next":[{"float":0.123456789012345678901,"n":9007199254740993}, " } \\" ["], "x":null }'
  const loaded = decodeProject('{"extensions" : ' + bytes + ',' + canonical.slice(1))
  const output = encodeProject(apply(loaded, { type: 'title', title: 'Музей' }))
  assert.ok(output.includes(bytes))
  assert.ok(Object.isFrozen(loaded.extensions.next))
  assert.equal(encodeProject(decodeProject(output)), output)
})

test('strict portable envelope rejects lossy input, ambiguous fields, out-of-bounds and oversize documents', () => {
  const a = initial.items[0]
  for (const malformed of [
    '', '{', 'null', '[]', '{"v":2,' + canonical.slice(1),
    '{"\\u0076":2,' + canonical.slice(1),
    '{"extensions":{"key":1,"key":2},' + canonical.slice(1),
    '{"extensions":{"__proto__":{}},' + canonical.slice(1),
    '{"extensions":{"n":1e999},' + canonical.slice(1),
    '{"extensions":{"name":"\\ud800"},' + canonical.slice(1),
    '{"extensions":{"\\ud800":true},' + canonical.slice(1),
    canonical.replace('"x":110', '"x":1e-500'),
    canonical.replace('"x":110', '"x":1.00000000000000001'),
    '{"extensions":{"deep":' + '['.repeat(5000) + ']'.repeat(5000) + '},' + canonical.slice(1),
    ' '.repeat(MAX_PROJECT_BYTES) + canonical,
    JSON.stringify({ ...initial, extensions: { words: 'Ә'.repeat(MAX_PROJECT_BYTES / 2) } }),
    ...[ { v: 2 }, { title: ' ' }, { id: 'a/b' }, { title: '\ud800' }, { title: '\u0000' },
      { room: { width: -1, depth: 50 } }, { extensions: [] }, { injected: 1 },
      { items: [a, a] }, { items: [{ ...a, kind: 'unrecognized' }] }, { items: [{ ...a, x: 0.5 }] },
      { items: [{ ...a, depth: 0 }] }, { items: [{ ...a, y: -2 }] },
      { items: Array.from({ length: MAX_ITEMS + 1 }, (_, i) => ({ ...a, id: String(i) })) },
    ].map(changes => JSON.stringify({ ...initial, ...changes })),
  ]) assert.throws(() => decodeProject(malformed))
  assert.throws(() => encodeProject({ ...initial, extensions: { invalid: undefined } }))
  assert.throws(() => apply(initial, { type: 'move', id: a.id, x: Number.NaN, y: 0 }))
})

test('dense worst case returns every unordered pair once', () => {
  const items = Array.from({ length: MAX_ITEMS }, (_, i) => ({ ...initial.items[0], id: 'x' + i }))
  const plan = decodeProject(encodeProject({ ...initial, items }))
  const pairs = analyze(plan).overlaps
  assert.equal(new Set(pairs.map(pair => pair.join(':'))).size, MAX_ITEMS * (MAX_ITEMS - 1) / 2)
})
