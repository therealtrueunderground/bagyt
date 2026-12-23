// Lets the boxes of the home page line really fall, once, and keeps the recording.
//
//   node scripts/bake-line.mjs            rewrites packages/workspace/src/sorting-line-falls.ts
//   node scripts/bake-line.mjs --check    fails when the recording is out of date
//
// A phone then only plays the recording: no physics engine, the same picture on every device.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { QUEUE } from '../packages/workspace/src/home-puzzles.ts';
import { GAP, PLATE, SORT, SPEED, START, TOP, along, pictures, sideOf, solids } from '../packages/workspace/src/sorting-line-shape.ts';

const file = fileURLToPath(new URL('../packages/workspace/src/sorting-line-falls.ts', import.meta.url));
const { Body, Box, ContactMaterial, Material, Quaternion, Vec3, World } = createRequire(new URL('../packages/workspace/package.json', import.meta.url))('cannon-es');

export const RATE = 30;
const TICKS = 8, STEP = 1 / (RATE * TICKS), SKIN = .006;

export function drop(ways) {
  const world = new World({ gravity: new Vec3(0, -9.81, 0) });
  world.solver.iterations = 60; world.solver.tolerance = 1e-5; world.allowSleep = true;
  const card = new Material('card'), steel = new Material('steel'), rollers = new Material('rollers');
  world.addContactMaterial(new ContactMaterial(card, card, { friction: .35, restitution: .04 }));
  world.addContactMaterial(new ContactMaterial(card, steel, { friction: .42, restitution: .06 }));
  world.addContactMaterial(new ContactMaterial(card, rollers, { friction: .03, restitution: 0 }));
  const parts = solids(), slide = new Set([1, 2, 3, 4, 5, 6, 7]);
  parts.forEach((part, i) => {
    const body = new Body({ mass: 0, material: slide.has(i) ? rollers : steel, shape: new Box(new Vec3(...part.size.map(n => n / 2))), position: new Vec3(...part.at) });
    body.quaternion.setFromEuler(part.tilt, 0, 0); world.addBody(body);
  });
  world.addBody(new Body({ mass: 0, material: steel, shape: new Box(new Vec3(30, 1, 30)), position: new Vec3(0, -1, 0) }));

  const edge = SORT - PLATE.width / 2 - .1, reach = (edge - START) / SPEED;
  const boxes = QUEUE.map((cm, i) => {
    const s = sideOf(cm), way = ways[i];
    // Real cartons never lie perfectly straight. The same small offsets every time keep the recording repeatable.
    return { cm, s, way, enters: i * GAP + reach, body: null, frames: [], twist: [.05, -.09, .07, .11, -.06, -.12][i], drift: [.18, -.22, -.12, .2, .04, -.08][i] };
  });
  const last = (QUEUE.length - 1) * GAP + reach, total = Math.ceil((last + 4.5) * RATE);
  for (let frame = 0; frame <= total; frame++) {
    for (const box of boxes) if (box.body) {
      const { position: p, quaternion: q } = box.body;
      box.frames.push([p.x, p.y, p.z, q.x, q.y, q.z, q.w]);
    }
    for (let k = 0; k < TICKS; k++) {
      const time = frame / RATE + k * STEP;
      for (const box of boxes) {
        if (!box.body && time >= box.enters - 1e-9) {
          const half = box.s / 2;
          box.first = frame + 1;
          box.body = new Body({ mass: 6 * box.s ** 3 / .2, material: card, shape: new Box(new Vec3(half + SKIN, half + SKIN, half + SKIN)), linearDamping: .02, angularDamping: .08, sleepSpeedLimit: .04, sleepTimeLimit: .35 });
          box.body.position.set(START + (time) * SPEED - QUEUE.indexOf(box.cm) * GAP * SPEED, TOP + half + SKIN, 0);
          box.body.velocity.set(SPEED, 0, 0); world.addBody(box.body);
        }
        const body = box.body;
        if (!body || box.free) continue;
        // Driven wheels of the plate: they turn the box aside with a limited push while they still touch it.
        const side = along[box.way], z = body.position.z * side;
        if (box.way === 'C' ? body.position.x > SORT + PLATE.width / 2 : z > PLATE.depth / 2 - .04) { box.free = true; continue; }
        if (body.position.x < SORT - .3) { body.velocity.x = SPEED; continue; }
        const pull = 7.5 * STEP, toward = (now, goal) => now + Math.max(-pull, Math.min(pull, goal - now));
        if (box.way === 'C') { body.velocity.x = toward(body.velocity.x, SPEED * .92); continue; }
        body.velocity.x = toward(body.velocity.x, box.drift); body.velocity.z = toward(body.velocity.z, side * 1.75);
        body.angularVelocity.y = toward(body.angularVelocity.y, box.twist * side * 4);
      }
      world.step(STEP);
    }
  }
  return { boxes, total };
}

const round = n => Math.round(n * 1000);
/** Millimetres and thousandths, written as differences: a box at rest costs one zero per frame and packs to nothing. */
function pack({ boxes }) {
  return boxes.map(box => {
    let before = [0, 0, 0, 0, 0, 0, 0], sign = 1, prior = null;
    const rows = [];
    for (const frame of box.frames) {
      if (prior && frame.slice(3).reduce((sum, n, i) => sum + n * sign * prior[i], 0) < 0) sign = -sign;
      const now = [...frame.slice(0, 3), ...frame.slice(3).map(n => n * sign)].map(round);
      prior = now.slice(3); rows.push(now.map((n, i) => n - before[i])); before = now;
    }
    while (rows.length > 1 && rows.at(-1).every(n => n === 0)) rows.pop();
    return { first: box.first, rows };
  });
}
const text = () => {
  const baked = Object.fromEntries(pictures.map(ways => [ways, pack(drop(ways))]));
  const body = Object.entries(baked).map(([ways, boxes]) => `  ${ways}: [\n${boxes.map(({ first, rows }) => `    [${first}, '${rows.map(row => row.every(n => n === 0) ? '' : row.join(' ')).join(',')}'],`).join('\n')}\n  ],`).join('\n');
  return `// Written by scripts/bake-line.mjs. Do not edit by hand: change the shape or the script and run it again.\n// For every picture and box: the first recorded frame, then differences of x y z (mm) and the quaternion (1/1000).\nexport const RATE = ${RATE}\nexport const falls: Record<string, readonly (readonly [number, string])[]> = {\n${body}\n}\n`;
};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const next = text();
  if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8') !== next) { console.error('Запись падения коробок устарела: node scripts/bake-line.mjs'); process.exitCode = 1; } else console.log('Запись падения коробок совпадает.');
  } else { writeFileSync(file, next); console.log(`${pictures.length} исходов, ${(next.length / 1024).toFixed(0)} КБ`); }
}
