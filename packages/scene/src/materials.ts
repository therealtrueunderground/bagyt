import type { PlanObject as Item } from '@bagyt/project-domain';
import { footprint, type View } from './geometry';

type Ink = CanvasRenderingContext2D;

const ink = '#20263d';
const pine = '#225950';

function plate(g: Ink, x: number, y: number, w: number, h: number, radius: number,
  fill: string | CanvasGradient, line?: string, pen = 1) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.lineWidth = pen;
    g.strokeStyle = line;
    g.stroke();
  }
}

function wash(g: Ink, w: number, h: number, light: string, shade: string) {
  const mix = g.createLinearGradient(0, 0, w, h);
  mix.addColorStop(0, light);
  mix.addColorStop(1, shade);
  return mix;
}

function desk(g: Ink, w: number, h: number, d: number) {
  plate(g, 0, 0, w, h, d * .1, '#a66837', ink, 1.4);
  plate(g, 1, 1, w - 2, h - d * .08 - 1, d * .08, wash(g, w, h, '#ffdc99', '#da9855'), '#ffe4b8');
  g.lineWidth = .85;
  g.strokeStyle = '#8f542541';
  for (let i = 1; i < 9; ++i) {
    const y = i * h / 10;
    g.beginPath();
    g.moveTo(.05 * w, y);
    g.bezierCurveTo(.41 * w, y + Math.sin(i) * d * .16,
      .63 * w, y - Math.sin(i * 4) * d * .11, .95 * w, y);
    g.stroke();
  }
  if (d < 21) return;
  // Two sheets and a pencil, all contained inside the tabletop.
  g.save();
  g.translate(.41 * w, .46 * h);
  g.scale(d, d);
  g.rotate(-.14);
  plate(g, -.30, -.23, .58, .50, .015, '#9f674a88');
  plate(g, -.34, -.27, .6, .5, .018, '#b0ccc0');
  g.rotate(.22);
  plate(g, -.28, -.28, .59, .49, .013, '#fff9e9');
  g.strokeStyle = pine;
  g.lineWidth = .022;
  g.beginPath();
  g.moveTo(-.2, .12);
  g.lineTo(-.2, -.035);
  g.lineTo(-.04, -.18);
  g.lineTo(.115, -.035);
  g.lineTo(.115, .12);
  g.closePath();
  g.moveTo(-.24, 0);
  g.lineTo(-.04, -.18);
  g.lineTo(.16, 0);
  g.stroke();
  g.restore();
  g.save();
  g.translate(.82 * w, .47 * h);
  g.scale(d, d);
  g.rotate(.20);
  plate(g, -.05, -.27, .08, .49, .015, '#93432c');
  g.fillStyle = ink;
  g.beginPath();
  g.moveTo(-.05, .22);
  g.lineTo(-.01, .31);
  g.lineTo(.03, .22);
  g.fill();
  g.restore();
}

function casework(g: Ink, w: number, h: number, d: number) {
  plate(g, 0, 0, w, h, d * .10, '#163742', ink, 1.4);
  plate(g, 1, 1, w - 2, h - .12 * d - 1, d * .08, '#438882', '#a4ccba');
  g.save();
  plate(g, .1*d, .12*d, w - .2*d, h - .33*d, d * .05,
    wash(g, w, h, '#bfded3', '#74a5af'));
  g.clip();
  // Inlaid ridges below the diagonal highlights of the glass.
  for (let row = 0; row < 2; ++row) {
    g.fillStyle = row ? '#215553' : '#4c7c79';
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= 7; ++i) {
      const y = (.435 + row * .19 + Math.sin(i * 5 + row * 3) * .17) * h;
      g.lineTo(i * w / 7, y);
    }
    g.lineTo(w, h);
    g.fill();
  }
  g.beginPath();
  g.arc(.76 * w, .34 * h, .13 * d, 0, Math.PI * 2);
  g.fillStyle = '#ffcf72';
  g.fill();
  g.transform(1, 0, -.42, 1, h * .13, 0);
  g.fillStyle = '#ffffff47';
  g.fillRect(.23 * w, 0, .2 * d, h);
  g.fillRect(.23 * w + .26 * d, 0, .06 * d, h);
  g.restore();
}

function seat(g: Ink, w: number, h: number, d: number) {
  plate(g, 0, 0, w, h, d * .22, '#823f35', ink, 1.4);
  const count = Math.min(5, Math.max(1, Math.round(w / h)));
  const width = (w - .12 * d) / count;
  for (let i = 0; i < count; ++i) {
    const x = .06 * d + width * i;
    plate(g, x, .045*d, width - 1, h - .16*d, .15*d,
      wash(g, w, h, '#f3ad83', '#bf6040'), '#fcd4b2', .8);
    g.save();
    g.setLineDash([2, 2]);
    g.strokeStyle = '#964c37';
    g.lineWidth = .8;
    g.beginPath();
    g.roundRect(x + .075*d, .125*d, width - .18*d, h - .32*d, .10*d);
    g.stroke();
    g.restore();
    g.beginPath();
    g.arc(x + .5 * width, .46 * h, .05 * d, 0, 2 * Math.PI);
    g.fillStyle = '#94412e';
    g.fill();
  }
}

function rosette(g: Ink, w: number, h: number) {
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(w, h);
  g.beginPath();
  g.arc(0, 0, .35, 0, 2 * Math.PI);
  g.strokeStyle = '#db9761';
  g.lineWidth = .075;
  g.stroke();
  g.fillStyle = '#603e32';
  g.fill();
  for (let i = 0; i < 11; ++i) {
    g.rotate(2.4);
    const r = i < 7 ? .455 + .026 * Math.sin(i * 7) : .29;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-.17, -r * .45, -.12, -r * .88, 0, -r);
    g.bezierCurveTo(.12, -r * .8, .15, -r * .3, 0, 0);
    g.fillStyle = wash(g, .06, -r, '#14423a', i < 7 ? '#549370' : '#9cbb68');
    g.fill();
    g.strokeStyle = '#153c34';
    g.lineWidth = .013;
    g.stroke();
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(-.03, -.19, 0, -r * .89);
    g.strokeStyle = '#dce89d9e';
    g.stroke();
  }
  g.restore();
}

function rug(g: Ink, w: number, h: number, d: number) {
  g.fillStyle = '#286887';
  g.fillRect(0,0,w,h);
  if (d < 10) return;
  const edge = Math.min(10,d * .09);
  g.lineWidth = Math.max(1,edge * .3);
  g.strokeStyle = '#f1d9ae';
  g.strokeRect(edge,edge,w-2*edge,h-2*edge);
  g.setLineDash([edge * .5,edge * .45]);
  g.strokeStyle = '#92c8c7';
  g.strokeRect(edge*1.7,edge*1.7,w-3.4*edge,h-3.4*edge);
  // Woven stripes, not floor-grid or measurement lines.
  g.fillStyle = '#a4c7d036';
  const step = Math.max(3,h / 70);
  for (let y = edge * 2; y < h - edge * 2; y += step) g.fillRect(edge*2,y,w-edge*4,1);
}

/** The short edge bounds all detail. Very small objects stay legible as silhouettes. */
export function furniture(g: Ink, view: View, item: Item, raised: boolean) {
  const { x, y, width: w, height: h } = footprint(item, view);
  const d = Math.min(w, h);
  g.save();
  g.translate(x, y);
  if (item.kind === 'rug') {
    rug(g,w,h,d);
  } else if (d < 10) {
    g.fillStyle = item.kind === 'bench' ? '#a34732' : item.kind === 'table' ? '#b97334' : pine;
    g.fillRect(0, 0, Math.max(1, w), Math.max(1, h));
  } else {
    const lift = Math.min(raised ? 12 : 7, d * (raised ? .24 : .14));
    for (const k of [.5, 1, 1.4]) {
      plate(g, k * lift * .54, k * lift, w, h, item.kind === 'plant' ? d/2 : d * .16, '#44312018');
    }
    switch (item.kind) {
      case 'table': desk(g, w, h, d); break;
      case 'bench': seat(g, w, h, d); break;
      case 'display': casework(g, w, h, d); break;
      case 'plant': rosette(g, w, h); break;
    }
  }
  g.restore();
}
