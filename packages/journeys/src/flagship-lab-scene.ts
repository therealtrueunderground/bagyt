import { sockets, type Observation, type Port, type Ports } from './flagship-lab-model'

type XY = [number, number]
export type View = { yaw: number; elevation: number }
export const defaultView: View = { yaw: -Math.PI / 4, elevation: .79 }
const full = 2 * Math.PI

// Orthographic camera over the horizontal optical bench. A projected circle
// is an exact ellipse. Hit areas and depth order use this same transformation.
export function projectBench(width: number, height: number, { yaw, elevation }: View) {
  const u = Math.cos(yaw), v = Math.sin(yaw)
  const s = Math.sin(elevation), c = Math.cos(elevation)
  const scale = Math.min(width / 6.55, height / (6.65 * s + .65 * c))
  const at = (x: number, y: number, z = 0): XY => [
    width / 2 + scale * (x * u - y * v),
    height / 2 + scale * ((x * v + y * u) * s - (z - .05) * c),
  ]
  const locations = sockets.map((_, i) => {
    const a = Math.PI + i * Math.PI / 2
    const x = Math.cos(a) * 1.94, y = Math.sin(a) * 1.94
    return { id: i as Port, x, y, depth: x * v + y * u, label: at(1.44 * x, 1.44 * y, .04) }
  }).sort((a, b) => a.depth - b.depth)
  const hit = (x: number, y: number, ports: Ports) => {
    const near = ([cx, cy]: XY, r: number) => Math.hypot(x - cx, y - cy) <= r
    for (const p of locations) if (near(p.label, Math.max(17, .29 * scale))) return p.id
    for (let i = locations.length - 1; i >= 0; i--) {
      const p = locations[i]!
      if (near(at(p.x, p.y, ports[p.id] ? .38 : 0), Math.max(19, .68 * scale))) return p.id
    }
  }
  return { at, locations, hit, scale, s }
}

export function drawBench(ctx: CanvasRenderingContext2D, width: number, height: number,
  view: View, setup: Observation, selected: Port, drop?: Port) {
  const { at, locations, scale, s } = projectBench(width, height, view)
  const { ports, point } = setup
  const gradient = (g: CanvasGradient, colors: string[]) => {
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  const backdrop = gradient(ctx.createLinearGradient(0, 0, 0, height), [
    '#050e23', '#132d4c', point === 'city' ? '#895746' : point === 'steppe' ? '#2c6271' : '#41688c', '#071629',
  ])
  ctx.fillStyle = backdrop
  ctx.fillRect(0, 0, width, height)
  // Stable scenery: no animation loop, new stars or random changes on drag.
  for (let i = 1; i <= 100; i++) {
    const x = width * (i * .61803399 % 1), y = height * .63 * (i * i * .19871 % 1)
    ctx.fillStyle = i % 6 ? '#badcff66' : '#fffcec'
    ctx.fillRect(x, y, i % 6 ? 1 : 1.6, i % 6 ? 1 : 1.6)
  }
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer ? '#071324' : '#10223b'
    ctx.beginPath()
    ctx.moveTo(0, height)
    for (let i = 0; i <= 64; i++) {
      const ridge = Math.sin(i * 2.3) * .2 + Math.cos(i * .85 + layer) * .3 + Math.sin(i * .46 + layer)
      ctx.lineTo(i / 64 * width, height * (.63 + layer * .09 - ridge * (point === 'mountain' ? .092 : .022)))
    }
    ctx.lineTo(width, height)
    ctx.fill()
  }
  if (point === 'city') {
    ctx.fillStyle = '#ffc478'
    for (let i = 0; i < 58; i++) ctx.fillRect(width * (i * .368 % 1), height * (.68 + Math.sin(i) * .016), 2, 1)
  }

  const stroke = (from: XY, to: XY, color: string, size = 1) => {
    ctx.beginPath()
    ctx.moveTo(...from)
    ctx.lineTo(...to)
    ctx.strokeStyle = color
    ctx.lineWidth = size
    ctx.stroke()
  }
  const disk = (pos: XY, radius: number, fill: string | CanvasGradient, rim?: string, line = 1) => {
    ctx.beginPath()
    ctx.ellipse(...pos, scale * radius, scale * radius * s, 0, 0, full)
    ctx.fillStyle = fill
    ctx.fill()
    if (rim) {
      ctx.strokeStyle = rim
      ctx.lineWidth = line
      ctx.stroke()
    }
  }
  const silver = ['#6d849f', '#f1fafc', '#c4d6e6', '#8da4bb', '#59748f']
  const dark = ['#102236', '#42617c', '#273951', '#0c1b30', '#243c53']
  const cylinder = (x: number, y: number, z: number, h: number, radius: number, sides: string[], lid: string) => {
    const [cx, cy] = at(x, y, z), top = at(x, y, z + h)
    const r = scale * radius
    ctx.beginPath()
    ctx.ellipse(cx, cy, r, r * s, 0, 0, Math.PI)
    ctx.ellipse(...top, r, r * s, 0, Math.PI, 0, true)
    ctx.closePath()
    ctx.fillStyle = gradient(ctx.createLinearGradient(cx - r, cy, cx + r, cy), sides)
    ctx.fill()
    disk(top, radius, lid, '#ccedff73')
  }
  const glass = (x: number, y: number, z: number, r: number) => {
    const [cx, cy] = at(x, y, z), d = scale * r
    const lens = ctx.createRadialGradient(cx + d * .26, cy - d * .16, d * .02, cx, cy, d)
    disk([cx, cy], r, gradient(lens, ['#030e2a', '#0f316e', '#138da5', '#75f3ef', '#193859']), '#c3ffff')
    disk([cx, cy], r * .88, '#002d510f', '#99f8ff80')
    ctx.beginPath()
    ctx.ellipse(cx, cy, d * .73, d * .73 * s, 0, 3.6, 4.8)
    ctx.strokeStyle = '#bcf9ffad'
    ctx.lineWidth = Math.max(1, d * .1)
    ctx.stroke()
  }
  const tick = (x: number, y: number, z: number, r: number, angle: number, len: number, color: string, size: number) => {
    const radial = (d: number) => at(x + d * Math.cos(angle), y + d * Math.sin(angle), z)
    stroke(radial(r), radial(r - len), color, size)
  }
  cylinder(0, 0, -.36, .22, 2.97, dark, '#233b50')
  cylinder(0, 0, -.14, .14, 3.03, silver, '#647e93')
  disk(at(0, 0), 2.96, '#192e47', '#d9efff')
  disk(at(0, 0), 2.61, '#223c52', '#687c90')
  disk(at(0, 0), 1.31, '#0b1e32', '#4b6a7a')
  for (let i = 0; i < 96; i++) tick(0, 0, 0, 2.94, full * i / 96, i % 6 ? .06 : .16, '#9cbacc', 1)
  const active = drop ?? selected
  for (const { x, y, id } of locations) {
    const connected = ports[id]?.connected
    const start = at(0, 0), end = at(x, y)
    stroke(start, end, '#081727', scale * .18)
    if (!connected) ctx.setLineDash([3, 4])
    stroke(start, end, connected ? '#65f5e3' : '#8396aa', Math.max(1.3, scale * .046))
    ctx.setLineDash([])
    disk(end, .66, '#112238', id === active ? '#ffcf70' : '#7b94a8', id === active ? 3 : 1)
    disk(end, .52, '#091728', '#35516b')
    if (!ports[id]) {
      stroke(at(x - .16, y), at(x + .16, y), '#bdd0e3', 2)
      stroke(at(x, y - .16), at(x, y + .16), '#bdd0e3', 2)
    }
  }
  // Separate depth-sorted groups; the hub obscures the far mounts, not the near ones.
  const hub = () => {
    cylinder(0, 0, 0, .18, 1.04, dark, '#93adc0')
    cylinder(0, 0, .18, .34, .95, silver, '#eef3f4')
    cylinder(0, 0, .52, .17, .98, dark, '#202b41')
    cylinder(0, 0, .69, .29, .94, silver, '#cddde6')
    cylinder(0, 0, .98, .07, .96, dark, '#14283d')
    glass(0, 0, 1.05, .78)
    for (let i = 0; i < 3; i++) tick(0, 0, 1.06, .79, i * full / 3, .79, '#0e2136', 2)
    cylinder(0, 0, 1.05, .06, .18, silver, '#243851')
  }
  const sensor = ({ id, x, y }: typeof locations[number]) => {
    const device = ports[id]
    if (!device) return
    cylinder(x, y, 0, .16, .51, dark, '#677f91')
    if (device.sensor === 'camera') {
      cylinder(x, y, .16, .29, .45, ['#924b13','#ffce6d','#f69f31','#bc5713'], '#ffd678')
      cylinder(x, y, .45, .23, .38, dark, '#172e42')
      glass(x, y, .68, .29)
    } else if (device.sensor === 'spectrometer') {
      cylinder(x, y, .16, .38, .49, silver, '#d8e2ea')
      disk(at(x, y, .54), .41, '#0a182d', '#425b75')
      const bands = ['#a88fff', '#759eff', '#6cddff', '#79e7aa', '#ffdb78', '#ff9867', '#ff6d68']
      bands.forEach((color, i) => {
        const dx = (i - 3) * .088
        stroke(at(x + dx, y - .2, .55), at(x + dx, y + .2, .55), color, .067 * scale)
      })
    } else {
      cylinder(x, y, .16, .29, .48, ['#235b67', '#75e5cb', '#458e90', '#184551'], '#173449')
      disk(at(x, y, .46), .4, '#f8f4db', '#88a1ad')
      for (let i = 0; i < 12; i++) tick(x, y, .46, .36, i * full / 12, .064, '#244355', 1)
      tick(x, y, .46, .28, -1.42, .28, '#173349', 2)
      tick(x, y, .46, .19, .48, .19, '#173349', 2)
    }
  }
  for (const p of locations) if (p.depth < 0) sensor(p)
  hub()
  for (const p of locations) if (p.depth >= 0) sensor(p)
  const radius = Math.max(10, Math.min(15, scale * .225))
  ctx.font = '700 ' + Math.round(radius * 1.1) + 'px system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const { label: [x, y], id } of locations) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, full)
    ctx.fillStyle = id === active ? '#ffd580' : '#0a2038'
    ctx.fill()
    ctx.strokeStyle = ports[id]?.connected ? '#68f4e7' : '#bacbda'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = id === active ? '#0a2038' : '#f0f9ff'
    ctx.fillText(sockets[id], x, y + .5)
  }
}
