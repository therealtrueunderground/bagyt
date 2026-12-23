// Ayaz Ata, the customer of the garland shift. Drawn in code, so his hands, brows and mouth can move.
// Units: he stands on y = 900 and is 860 units tall. No timers here: the caller gives him a state.
const RED = '#a3271c', DARK = '#7d1a13', FUR = '#f6f3ea', SHADE = '#cfd9e4', GOLD = '#e6a83f', SKIN = '#efc09b', BLUE = '#0b57d0', DEEP = '#083f98', INK = '#14263d', LINE = 'stroke="#1b1a33" stroke-width="9" stroke-linejoin="round" paint-order="stroke"';

/** A soft uneven edge: short tufts along a line, always the same for the same line. */
function tufts(points, size, lean = .35) {
  let d = '';
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i], [bx, by] = points[i + 1], dx = bx - ax, dy = by - ay, long = Math.hypot(dx, dy) || 1, n = Math.max(1, Math.round(long / size)), nx = dy / long, ny = -dx / long;
    for (let k = 0; k < n; k++) {
      const s = k / n, e = (k + 1) / n, out = size * (.42 + .2 * ((i * 7 + k * 5) % 4) / 3), m = s + (e - s) * (.5 + lean * .5);
      if (!d) d = `M${ax.toFixed(1)} ${ay.toFixed(1)}`;
      d += `Q${(ax + dx * m + nx * out * 1.7).toFixed(1)} ${(ay + dy * m + ny * out * 1.7).toFixed(1)} ${(ax + dx * e).toFixed(1)} ${(ay + dy * e).toFixed(1)}`;
    }
  }
  return d;
}
const arc = (ax, ay, bx, by, sag, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [ax + (bx - ax) * t, ay + (by - ay) * t + Math.sin(Math.PI * t) * sag]; });
const ring = (cx, cy, rx, ry, from, to, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
/** Koshkar-muiz, the ram's horns of Kazakh ornament. */
const horn = (x, y, k, turn = 0) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${k})" d="M0 16V-4C-3-24-30-26-31-7-31 6-15 8-13-3M0-4C3-24 30-26 31-7 31 6 15 8 13-3" fill="none" stroke="${GOLD}" stroke-width="7" stroke-linecap="round"/>`;

export const REST = { x: 0, lean: 0, tilt: 0, brow: 0, look: 0, up: 0, mouth: 0, smile: .3, blink: 0, squash: 0, left: [62, 28], right: [62, 28], watch: 0, beard: 0 };
/** Angles of the shoulder and the elbow in degrees: 90 hangs down, 0 points to the side, negative is up. */
export const POSES = {
  wait: { ...REST, left: [78, 24], right: [78, 24], smile: .45, brow: -.1 },
  alarm: { ...REST, left: [70, -78], right: [-46, -58], brow: 1, smile: -.35, look: .7, up: .7, tilt: 3, watch: 1, lean: -2 },
  ask: { ...REST, left: [80, 30], right: [14, -22], brow: .8, smile: .5, look: 1, lean: 5, tilt: 4 },
  sly: { ...REST, left: [66, -96], right: [66, -96], brow: -.35, smile: .7, look: 1, tilt: 6 },
  call: { ...REST, left: [72, 26], right: [-34, -14], brow: .7, smile: .8, look: .2, lean: 3, tilt: -3 },
  hold: { ...REST, left: [72, 33], right: [72, 33], smile: .5, brow: .25 },
  joy: { ...REST, left: [-52, -20], right: [-52, -20], brow: 1, smile: 1, up: .3, tilt: 0 },
};
export const mix = (a, b, t) => Object.fromEntries(Object.keys(REST).map(k => [k, Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t]));

function arm(side, [shoulder, elbow], watch) {
  const s = side, x = 300 + s * 104, y = 448, a = shoulder * Math.PI / 180, b = (shoulder + elbow) * Math.PI / 180, up = 104, low = 92;
  const ex = x + s * Math.cos(a) * up, ey = y + Math.sin(a) * up, hx = ex + s * Math.cos(b) * low, hy = ey + Math.sin(b) * low, turn = Math.atan2(hy - ey, hx - ex) * 180 / Math.PI;
  const cuff = tufts(ring(0, 0, 30, 47, 0, 360, 12), 17), thumb = s > 0 ? -1 : 1;
  return `<g><path d="M${x} ${y}L${ex} ${ey}L${hx} ${hy}" fill="none" stroke="#1b1a33" stroke-width="97" stroke-linejoin="round" stroke-linecap="round"/><path d="M${x} ${y}L${ex} ${ey}L${hx} ${hy}" fill="none" stroke="${s < 0 ? DARK : RED}" stroke-width="88" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M${x} ${y + 22}L${ex} ${ey + 24}L${hx} ${hy + 22}" fill="none" stroke="${DARK}" stroke-width="42" stroke-linejoin="round" stroke-linecap="butt" opacity="${s < 0 ? 0 : .55}"/>
    <g transform="translate(${hx} ${hy}) rotate(${turn})">
      <g transform="translate(52 0)"><path d="M4 ${thumb * 26}q14 ${thumb * 34} 34 ${thumb * 20}q8 ${-thumb * 16}-10 ${-thumb * 22}Z" fill="${BLUE}" ${LINE}/><path d="M-6-34C22-44 58-32 60 0 58 30 22 42-6 34Z" fill="${BLUE}" ${LINE}/><path d="M-6 34C22 42 58 30 60 0 44 18 22 22-6 18Z" fill="${DEEP}"/><path d="M4 ${thumb * 26}q14 ${thumb * 34} 34 ${thumb * 20}q8 ${-thumb * 16}-10 ${-thumb * 22}Z" fill="${BLUE}"/></g>
      <path d="${cuff}Z" fill="${FUR}" ${LINE} transform="translate(30 0)"/><path d="M34 40C52 26 54-10 44-34" fill="none" stroke="${SHADE}" stroke-width="9" stroke-linecap="round" opacity=".8"/>
    </g>
    ${watch > .02 ? `<g opacity="${Math.min(1, watch * 1.6)}" transform="translate(${hx + Math.cos(b) * s * 74} ${hy + Math.sin(b) * 74 + 6})"><path d="M0-6Q${-s * 40} 60 ${-s * 78} 26" fill="none" stroke="${GOLD}" stroke-width="6" stroke-dasharray="3 9" stroke-linecap="round"/><circle r="43" fill="${GOLD}" ${LINE}/><circle r="33" fill="#fffaf0"/><path d="M0 2V-22M0 2L13 9" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><rect x="-8" y="-57" width="16" height="15" rx="5" fill="${GOLD}"/></g>` : ''}</g>`;
}

/** `state` is a pose, possibly in between two poses. `t` is time in seconds: he breathes and his beard follows a little later.
    `board` is a drawing he holds before him, around the point 300, 616. Only the tips of his mittens lie over its edges. */
export function ayaz(state, t = 0, board = '') {
  const p = { ...REST, ...state }, breath = Math.sin(t * 1.9), sway = Math.sin(t * 1.9 - .7), eye = Math.max(.06, 1 - p.blink), open = Math.max(0, p.mouth), sm = p.smile;
  const beardX = p.beard * 16 + sway * 2.2 - p.tilt * .9, face = p.look * 9, high = -p.up * 6, wide = 1 + p.squash * .5 + breath * .004, tall = 1 - p.squash + breath * .006;
  const hem = arc(112, 806, 488, 806, 42, 12), front = [[278, 470], [272, 600], [268, 720], [266, 842]], frontR = [[334, 842], [332, 720], [328, 600], [322, 470]];
  const band = [...arc(182, 252, 418, 252, -30, 9)], bandBack = [...arc(424, 300, 176, 300, -26, 9)];
  const beard = [[194, 294], [186, 392], [196, 462], [224, 528], [262, 584], [300, 618], [338, 584], [376, 528], [404, 462], [414, 392], [406, 294]];
  const brow = side => { const lift = -p.brow * 9, inner = -5 * Math.max(0, p.brow) + 9 * Math.max(0, -p.brow); return `<path d="M${300 + side * 22 + face} ${304 + lift + high * .5 + inner}q${side * 22}-20 ${side * 54} ${2 - inner}" fill="none" stroke="#c98f6c" stroke-width="23" stroke-linecap="round"/><path d="M${300 + side * 22 + face} ${304 + lift + high * .5 + inner}q${side * 22}-20 ${side * 54} ${2 - inner}" fill="none" stroke="${FUR}" stroke-width="17" stroke-linecap="round"/>`; };
  const look = side => `<g transform="translate(${300 + side * 43 + face * 1.35} ${322 + high * 1.6}) scale(1 ${eye})"><ellipse rx="13.5" ry="18" fill="${INK}"/><circle cx="4.5" cy="-6.5" r="4.6" fill="#fff"/></g>`;
  return `<g transform="translate(${p.x} 0) translate(300 890) scale(${wide} ${tall}) translate(-300 -890)">
    <g><path d="M190 812h92v64q0 18-18 18h-88q-10-34 14-52Z" fill="${DEEP}" ${LINE}/><path d="M318 812h92l6 30q22 18 12 52h-94q-16 0-16-18Z" fill="${BLUE}" ${LINE}/></g>
    <g transform="rotate(${p.lean} 300 860)">
      ${board ? '' : arm(-1, p.left, p.watch)}
      <path d="M206 402C158 482 128 650 112 806Q300 866 488 806C472 650 442 482 394 402Z" fill="${RED}" ${LINE}/>
      <path d="M206 402C158 482 128 650 112 806Q160 826 214 834C214 690 214 540 232 420Z" fill="${DARK}" opacity=".62"/>
      ${[-3, -2, -1, 1, 2, 3].map(i => horn(300 + i * 47 + Math.sign(i) * 9, 757 - Math.abs(i) * 5, .7, -i * 2.2)).join('')}
      <path d="M170 592Q300 640 430 592L434 632Q300 682 166 632Z" fill="${GOLD}"/><path d="M168 620Q300 668 432 620L434 632Q300 682 166 632Z" fill="#b87a1e" opacity=".7"/>
      <path d="${tufts(front, 21)}L334 842${tufts(frontR, 21).replace(/^M[^Q]+/, '')}Z" fill="${FUR}"/>
      <path d="${tufts(hem.slice().reverse().map(([x, y]) => [x, y - 24]), 23)}L112 ${806 + 6}${tufts(hem.map(([x, y]) => [x, y + 22]).reverse().reverse(), 23, -.35).replace(/^M[^Q]+/, '').replace(/Q/g, 'Q')}Z" fill="${FUR}"/>
      <path d="M118 822Q300 878 482 822" fill="none" stroke="${SHADE}" stroke-width="13" stroke-linecap="round"/>
      ${board ? '' : arm(1, p.right, 0)}
      <g transform="rotate(${p.tilt} 300 420)">
        <ellipse cx="300" cy="326" rx="104" ry="92" fill="${SKIN}" ${LINE}/>
        <ellipse cx="${236 + face}" cy="356" rx="21" ry="14" fill="#e2836d" opacity=".75"/><ellipse cx="${364 + face}" cy="356" rx="21" ry="14" fill="#e2836d" opacity=".75"/>
        <g transform="translate(${beardX} 0)"><path d="${tufts(beard, 34, .1)}" fill="none" stroke="#1b1a33" stroke-width="9" stroke-linejoin="round"/><path d="${tufts(beard, 34, .1)}C398 366 352 372 300 372 248 372 202 366 194 294Z" fill="${FUR}"/>
          <path d="M404 338C410 440 366 548 302 612 344 520 352 452 340 398Z" fill="${SHADE}" opacity=".85"/><path d="M252 446Q264 516 292 560M306 452Q312 506 306 548" fill="none" stroke="${SHADE}" stroke-width="8" stroke-linecap="round"/></g>
        <path d="M${268 + face} ${400 - sm * 3}Q${300 + face} ${404 + sm * 24 + open * 10} ${332 + face} ${400 - sm * 3}Q${300 + face} ${408 + sm * 20 + open * 58} ${268 + face} ${400 - sm * 3}Z" fill="#5c1712" stroke="#5c1712" stroke-width="5" stroke-linejoin="round"/>
        ${open > .25 ? `<ellipse cx="${300 + face}" cy="${409 + sm * 10 + open * 22}" rx="${13 + open * 4}" ry="${4 + open * 7}" fill="#d8604f"/>` : ''}
        <path d="M${300 + face} ${374 - open * 5}C${272 + face} ${362 - open * 5} ${214 + face} ${378 - sm * 8} ${204 + face} ${414 - sm * 22}C${238 + face} ${424 - sm * 8} ${282 + face} ${412} ${300 + face} ${392 - open * 4}C${318 + face} 412 ${362 + face} ${424 - sm * 8} ${396 + face} ${414 - sm * 22}C${386 + face} ${378 - sm * 8} ${328 + face} ${362 - open * 5} ${300 + face} ${374 - open * 5}Z" fill="#fffdf7"/>
        <ellipse cx="${300 + face * 1.7}" cy="${356 + high * .6}" rx="25" ry="20" fill="#e79a7c"/><ellipse cx="${294 + face * 1.7}" cy="${349 + high * .6}" rx="8" ry="5" fill="#f6c4ab"/>
        ${look(-1)}${look(1)}${brow(-1)}${brow(1)}
        <g transform="translate(0 -26)"><path d="M196 262C190 150 236 74 300 74 364 74 410 150 404 262Q300 226 196 262Z" fill="${RED}" ${LINE}/><path d="M196 262C190 150 236 74 300 74 250 104 232 170 240 246Z" fill="${DARK}" opacity=".62"/>
        <path d="M300 78V222" stroke="${DARK}" stroke-width="5" opacity=".6"/>${horn(300, 176, 1.12)}<circle cx="300" cy="72" r="15" fill="${GOLD}" ${LINE}/>
        <path d="${tufts(band, 27)}L424 300${tufts(bandBack, 27).replace(/^M[^Q]+/, '')}Z" fill="${FUR}" ${LINE}/><path d="M190 298Q300 262 410 298" fill="none" stroke="${SHADE}" stroke-width="11" stroke-linecap="round"/></g>
      </g>
      ${board && arm(-1, p.left, p.watch) + arm(1, p.right, 0) + board + [-1, 1].map(s => `<g transform="translate(${300 + s * 152} 664) rotate(${s * 9})"><ellipse rx="25" ry="34" fill="${BLUE}" ${LINE}/><path d="M${s * -6}-20q${s * -12} 18 0 38" fill="none" stroke="${DEEP}" stroke-width="6" stroke-linecap="round"/></g>`).join('')}
    </g></g>`;
}

const clamp = v => Math.min(1, Math.max(0, v));
/** A little back first, past the mark, then home. */
const spring = p => p <= 0 ? 0 : p >= 1 ? 1 : p < .16 ? -.055 * Math.sin(p / .16 * Math.PI) : 1 + 2.35 * ((p - .16) / .84 - 1) ** 3 + 1.35 * ((p - .16) / .84 - 1) ** 2;
/** Eyes and brows lead, the body follows, hands come last. */
const later = { look: -.09, up: -.09, brow: -.06, tilt: .03, smile: .02, left: .05, right: .05, watch: .05 };

function reach(cues, t) {
  let now = { ...REST, ...POSES[cues[0].pose], ...cues[0].add };
  for (const cue of cues.slice(1)) {
    if (t < cue.at - .1) break;
    const goal = { ...REST, ...POSES[cue.pose], ...cue.add }, over = cue.over ?? .55, p = key => spring((t - cue.at - (later[key] ?? 0)) / over);
    now = Object.fromEntries(Object.keys(REST).map(key => [key, Array.isArray(goal[key]) ? goal[key].map((v, i) => { const q = spring((t - cue.at - later[key] - i * .07) / over); return now[key][i] + (v - now[key][i]) * q; }) : now[key] + (goal[key] - now[key]) * p(key)]));
    const dip = clamp((t - cue.at) / (over * .7)); now.squash += dip > 0 && dip < 1 ? Math.sin(dip * Math.PI) * .035 : 0;
  }
  return now;
}
/** What he does at the time `t`. Every cue { at, pose, add, over } starts from where the one before got him. `talk` opens the mouth, 0..1. */
export function act(cues, t, talk = 0) {
  const now = reach(cues, t), before = reach(cues, t - .1), beat = (t + 1.3) % 3.4, turn = cues.some(cue => t > cue.at - .05 && t < cue.at + .1);
  now.beard = Math.max(-1, Math.min(1, (before.tilt - now.tilt) * .16 + (before.lean - now.lean) * .2 + (before.x - now.x) * .03));
  now.blink = turn || beat < .13 ? 1 : 0; now.mouth = Math.max(now.mouth, talk); now.brow += talk * .16; now.tilt += Math.sin(t * 7.1) * talk * 1.3 + Math.sin(t * .9) * .5; now.squash -= talk * .008;
  return now;
}
