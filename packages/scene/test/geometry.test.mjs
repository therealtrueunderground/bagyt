import test from 'node:test';
import assert from 'node:assert/strict';
import { footprint, pick, pixels, proposal, referenceEdges, viewOf } from '../src/geometry.ts';

const room = { width: 640, depth: 420 };
const identity = { left: 0, top: 0, scale: 1 };
const table = { id: 'T', label: 'Үстел', kind: 'table', x: 110, y: 170, width: 160, depth: 80 };
const origin = { x: 0, y: 0 };

test('uniform footprint, room fits, center hits do not depend on pixel density', () => {
  for (const [w,h] of [[288,310], [350, 312.25], [800, 550], [1800,350], [360, 900]]) {
    const v = viewOf(room,w,h);
    const box = footprint(table,v);
    assert(v.scale > 0 && v.left >= 0 && v.top >= 0);
    assert.equal(2 * v.left + v.scale * room.width, w);
    assert.equal(2 * v.top + v.scale * room.depth, h);
    assert.equal(box.width / box.height, 2);
    assert.equal(pick([table],v,{ x:box.x + box.width/2, y:box.y + box.height/2 },false),table);
    assert.equal(pick([table],v,origin,false), null);
  }
});

test('touch expansion cannot shadow a direct hit, overlapping items painted last win', () => {
  const small = { ...table, id: 'B', width: 6, depth: 6 };
  const nearby = { ...table, x: 125, y: 173 };
  assert.equal(pick([small],identity,nearby,true),small);
  assert.equal(pick([small],identity,nearby,false),null);
  assert.equal(pick([table,small],identity,nearby,true),table);
  assert.equal(pick([table,small],identity,{ x:111, y:171 },false),small);
  assert.equal(pick([table],identity,{ x:NaN, y:171 },true),null);
  assert.equal(pick([table],viewOf(room,0,0),origin,true),null);
});

test('movement threshold, snap, off-grid original and return-to-start are stable', () => {
  const item = { ...table, y:171 };
  assert.equal(proposal(room,item,identity,origin,{ x:2, y:2 }),null);
  assert.deepEqual(proposal(room,item,identity,origin,{ x:8, y:1 }),{ x:120, y:171 });
  assert.deepEqual(proposal(room,item,identity,origin,{ x:1100, y:-100 }),{ x:480, y:70 });
  assert.deepEqual(proposal(room,item,identity,origin,{ x:1100, y:-500 }),{ x:480, y:0 });
  assert.equal(proposal(room,item,identity,origin,origin),null);
  assert.equal(proposal(room,item,identity,origin,{ x:Infinity, y:1 }),null);
  assert.equal(proposal(room,item,viewOf(room,0,0),origin,{ x:200, y:1 }),null);
});

test('1 cm placement and edge alignment are exclusive, zoom-aware and keep the untouched axis', () => {
  const offGrid = { ...table, y:171 };
  const cursor = { x:62, y:0 };
  const edges = { x:[333,435], y:[173,212] };
  assert.deepEqual(proposal(room,offGrid,identity,origin,cursor,'unit'), { x:172,y:171 });
  assert.deepEqual(proposal(room,offGrid,identity,origin,cursor,'grid'), { x:170,y:171 });
  assert.deepEqual(proposal(room,offGrid,identity,origin,cursor,edges), { x:173,y:171,guideX:333 });
  assert.deepEqual(proposal(room,table,identity,origin,{ x:62, y:-33 },edges),
    { x:173,y:132,guideX:333,guideY:212 });
  assert.deepEqual(proposal(room,table,{...identity,scale:4},origin,{ x:240, y:0 },edges),
    { x:170,y:170 });
  assert.deepEqual(proposal(room,table,{...identity,scale:.1},origin,{ x:4, y:0 },edges),
    { x:150,y:170 });
  assert.deepEqual(proposal(room,table,identity,origin,{ x:500, y:-500 },edges), { x:480,y:0 });
});

test('only visible edges of other objects can pull a drag; equal distances are stable across order', () => {
  const edges = referenceEdges([table, { ...table, id:'clipped', x:230, y:200 },
    { ...table, id:'offscreen', x:380 }, { ...table, id:'below', y:290 }],
    table.id, identity, 350, 270);
  assert.deepEqual(edges, { x:[230], y:[200] });
  for (const x of [[223,229],[229,223]]) {
    assert.deepEqual(proposal(room,table,identity,origin,{ x:116,y:0 },{ x,y:[] }),
      { x:223, y:170, guideX:223 });
  }
});

test('full 256-object plan: align by nearest legal edge, independent of item order', () => {
  const hall = { width:3200, depth:3200 };
  const desks = Array.from({length:255}, (_,i) => ({
    ...table, id:'desk'+i, x:(i%16)*200+5, y:Math.floor(i/16)*200+7
  }));
  const v = viewOf(hall,1686,1686);
  const refs = referenceEdges([table,...desks],table.id,v,1686,1686);
  assert.equal(refs.x.length,510);
  // Independently enumerate the legal origins for every aligned placement.
  const origins = [...new Set(desks.flatMap(desk => [desk.x-table.width, desk.x, desk.x+desk.width]))]
    .filter(x => x >= 0 && x + table.width <= hall.width);
  const reversed = {x:[...refs.x].reverse(),y:[...refs.y].reverse()};
  for (let x = 140; x < 3040; ++x) {
    const cursor = { x:(x-table.x)*v.scale, y:0 };
    const next = proposal(hall,table,v,origin,cursor,refs);
    assert.deepEqual(next, proposal(hall,table,v,origin,cursor,reversed));
    const distance = Math.min(...origins.map(originX => Math.abs(x - originX)));
    if (distance*v.scale > 8) assert.deepEqual(next,{x, y:table.y});
    else {
      assert(origins.includes(next.x));
      assert.equal(Math.abs(next.x-x), distance);
      assert(refs.x.includes(next.guideX));
    }
  }
});

test('10,000 seeded movements cannot push furniture through a boundary', () => {
  let state = 3911;
  const rnd = max => {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * max);
  };
  for (let i=0; i<10_000; i++) {
    const width = rnd(room.width) + 1, depth = rnd(room.depth) + 1;
    const item = { ...table, width, depth, x:rnd(room.width-width+1), y:rnd(room.depth-depth+1) };
    const v = viewOf(room, rnd(1700)+1, rnd(850)+1);
    const start = { x:rnd(800), y:rnd(450) }, cursor = { x:rnd(2000)-500, y:rnd(1500)-450 };
    for (const mode of ['grid', 'unit', { x:[2,110,315,640], y:[1,150,201,420] }]) {
      const move = proposal(room,item,v,start,cursor,mode);
      if (!move) continue;
      assert(Number.isInteger(move.x) && Number.isInteger(move.y));
      assert(move.x >= 0 && move.y >= 0 && move.x + width <= room.width && move.y + depth <= room.depth);
      if (move.guideX !== undefined) assert([move.x, move.x + width].includes(move.guideX));
      if (move.guideY !== undefined) assert([move.y, move.y + depth].includes(move.guideY));
    }
  }
});

test('zero-sized / hidden and high-DPI surfaces never allocate unbounded buffers', () => {
  assert.equal(pixels(0, 200, 2), null);
  assert.equal(pixels(NaN, 200, 2), null);
  assert.deepEqual(pixels(320, 340, 2), { width:640, height:680 });
  for (const [w,h,d] of [[8000,4000,2], [1920, 1080, 3], [300, 600, 6], [40000, 10, 1]]) {
    const p = pixels(w,h,d);
    assert(p.width <= 4096 && p.height <= 4096 && p.width * p.height <= 4_000_000);
  }
});

test('zoom keeps dimension margins accessible and never pans a fully visible axis', () => {
  const v = viewOf(room,726,506,200,{x:-50000,y:50000});
  assert.deepEqual(v,{left:43,top:-377,scale:2});
  const wide = viewOf(room,2000,506,200,{x:8000,y:40});
  assert.deepEqual(wide,{left:360,top:43,scale:2});
  const fit = viewOf(room,726,506);
  assert.deepEqual(viewOf(room,726,506,100,{x:640,y:0}),fit);
  assert.deepEqual(viewOf(room,726,506,150,{x:NaN,y:Infinity}),viewOf(room,726,506,150));
});
