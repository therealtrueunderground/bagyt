import type { PlanCommandLabel } from '@bagyt/workspace';

// Tabler Icons 3.34.1, outline. See public/tabler-icons.LICENSE.txt.
// Paint each 24-unit stroke set once as a local high-DPI alpha mask. No
// inline artwork, network dependency, external font, or project canvas.
const strokes = {
  'layout-sidebar': 'M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z M9 4l0 16',
  'layout-sidebar-right': 'M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z M15 4l0 16',
  'maximize': 'M4 8v-2a2 2 0 0 1 2 -2h2 M4 16v2a2 2 0 0 0 2 2h2 M16 4h2a2 2 0 0 1 2 2v2 M16 20h2a2 2 0 0 0 2 -2v-2',
  'minimize': 'M15 19v-2a2 2 0 0 1 2 -2h2 M15 5v2a2 2 0 0 0 2 2h2 M5 15h2a2 2 0 0 1 2 2v2 M5 9h2a2 2 0 0 0 2 -2v-2',
  'layout-grid': 'M4 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z M14 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z M4 14m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z M14 14m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z',
  'copy': 'M7 7m0 2.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667z M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1',
  'focus-2': 'M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0 M12 3l0 2 M3 12l2 0 M12 19l0 2 M19 12l2 0 M12 12h.01',
  'layout-align-right': 'M20 4l0 16 M4 9m0 2a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z',
  'arrow-back-up': 'M9 14l-4 -4l4 -4 M5 10h11a4 4 0 1 1 0 8h-1',
  'arrow-forward-up': 'M15 14l4 -4l-4 -4 M19 10h-11a4 4 0 1 0 0 8h1',
  'file-import': 'M14 3v4a1 1 0 0 0 1 1h4 M5 13v-8a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2h-5.5m-9.5 -2h7m-3 -3l3 3l-3 3',
  'file-export': 'M14 3v4a1 1 0 0 0 1 1h4 M11.5 21h-4.5a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v5m-5 6h7m-3 -3l3 3l-3 3',
  'check': 'M5 12l5 5l10 -10',
  'keyboard': 'M2 6m0 2a2 2 0 0 1 2 -2h16a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2z M6 10l0 .01 M10 10l0 .01 M14 10l0 .01 M18 10l0 .01 M6 14l0 .01 M18 14l0 .01 M10 14l4 .01',
};
export type Glyph = keyof typeof strokes;
const masks = new Map<Glyph, string>();
function mask(name: Glyph) {
  if (!masks.has(name)) {
    const surface = document.createElement('canvas');
    surface.width = surface.height = 72;
    const ctx = surface.getContext('2d');
    if (!ctx) return;
    ctx.scale(3,3);
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(strokes[name]));
    masks.set(name, 'url(' + surface.toDataURL('image/png') + ')');
  }
  return masks.get(name);
}

export function CommandLabel({name, label, hint, caption}: {
  name:Glyph; label:string; hint?:string; caption?:string;
}) {
  const image = mask(name);
  if (!image) return <>{label}</>;
  return <>
    <span aria-hidden="true" className="desk-icon" style={{maskImage:image,WebkitMaskImage:image}}/>
    {caption && <span aria-hidden="true" className="desk-caption">{caption}</span>}
    <span className="desk-command-name">{label}</span>
    <span aria-hidden="true" className="desk-tooltip">{hint ?? label}</span>
  </>;
}

const projectIcons = {
  titleApply:'check', undo:'arrow-back-up', redo:'arrow-forward-up',
  import:'file-import', export:'file-export'
} as const;
export const planCommandLabel:PlanCommandLabel = (name,label) =>
  <CommandLabel name={projectIcons[name]} label={label}/>;
