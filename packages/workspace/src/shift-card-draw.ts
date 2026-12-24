/** The card as a picture. The same drawing is the preview and the file, so nobody sends what they have not seen. */
import { MAP, land, regions, spots, water } from './kz-map-shape'
import { streets, type City } from './kz-map-model'
import type { Card } from './shift-card-model'

const W = 1080, EDGE = 72, colours = { more: '#ffc46b', fine: '#c6d3e4', no: '#9fb0c6' }
const faces = () => { const look = getComputedStyle(document.documentElement), face = (name: string, spare: string) => look.getPropertyValue(name).trim() || spare; return { head: face('--bagyt-head', 'Montserrat, sans-serif'), type: face('--bagyt-type', 'Inter, sans-serif') } }

function lines(c: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = []; let line = ''
  for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (line && c.measureText(next).width > width) { out.push(line); line = word } else line = next }
  return [...out, line]
}

export async function drawCard(canvas: HTMLCanvasElement, card: Card, picture: string): Promise<void> {
  const { head, type } = faces(), c = canvas.getContext('2d')!, bars = new Image(); bars.src = picture
  await Promise.all([document.fonts.load(`700 40px ${head}`, 'ЯҚ'), document.fonts.load(`400 40px ${type}`, 'ЯҚ'), document.fonts.load(`600 40px ${type}`, 'ЯҚ'), bars.decode().catch(() => {})])
  // First everything is measured, then the height is known and the drawing starts.
  c.font = `600 38px ${type}`; const asked = card.questions.map(q => lines(c, q, W - EDGE * 2 - 330)), askedHeight = asked.reduce((sum, q) => sum + q.length * 50 + 20, 0)
  const scale = .9, mapTop = 226, rowsTop = mapTop + MAP.height * scale + 40, rowHeight = 112, boxTop = rowsTop + card.rows.length * rowHeight + 36, box = Math.max(330, 140 + askedHeight), H = Math.round(boxTop + box + 118)
  canvas.width = W; canvas.height = H
  const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0a1626'); sky.addColorStop(1, '#16395f'); c.fillStyle = sky; c.fillRect(0, 0, W, H)
  // Kazakh words are longer: the letters get smaller, never the words shorter.
  const fit = (text: string, size: number, width: number) => { do c.font = `700 ${size}px ${head}`; while (c.measureText(text).width > width && --size > 26) }
  c.fillStyle = '#fff'; c.textBaseline = 'alphabetic'; fit(card.title, 88, W - EDGE * 2); c.fillText(card.title, EDGE - 4, 138); c.fillStyle = '#c6d3e4'; c.font = `400 36px ${type}`; c.fillText(card.lead, EDGE, 196)

  c.save(); c.translate((W - MAP.width * scale) / 2, mapTop); c.scale(scale, scale); const ground = new Path2D(land)
  c.fillStyle = '#234264'; c.fill(ground); c.save(); c.clip(ground); c.strokeStyle = '#4d6b8d'; c.lineWidth = 1.2; c.stroke(new Path2D(regions.join(''))); c.fillStyle = '#0f2743'; c.fill(new Path2D(water)); c.restore(); c.strokeStyle = '#8fabca'; c.lineWidth = 2; c.stroke(ground)
  for (const city of card.cities as City[]) {
    const [x, y] = spots[city], glow = c.createRadialGradient(x, y, 0, x, y, 74); glow.addColorStop(0, '#ffd58af2'); glow.addColorStop(.22, '#ffb14a80'); glow.addColorStop(1, '#ff9a2e00'); c.fillStyle = glow; c.fillRect(x - 74, y - 74, 148, 148)
    c.fillStyle = '#ffe9bd'; for (const [dx, dy, r] of streets(city)) { c.beginPath(); c.arc(x + dx, y + dy, r * 1.3, 0, 7); c.fill() }
    c.beginPath(); c.arc(x, y, 8, 0, 7); c.fillStyle = '#fff'; c.fill()
  }
  c.restore()

  card.rows.forEach((row, i) => {
    const y = rowsTop + i * rowHeight; c.textAlign = 'right'; c.font = `600 34px ${type}`; c.fillStyle = row.feel ? colours[row.feel] : '#fff'; const side = row.felt ? c.measureText(row.felt).width + 32 : 0; if (row.felt) c.fillText(row.felt, W - EDGE, y + 46)
    c.textAlign = 'left'; c.fillStyle = '#fff'; fit(row.role, 44, W - EDGE * 2 - side)
    c.fillText(row.role, EDGE, y + 46); c.fillStyle = '#b9cbe0'; c.font = `400 32px ${type}`; c.fillText(row.place, EDGE, y + 90)
  })

  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(EDGE - 24, boxTop, W - EDGE * 2 + 48, box, 36); c.fill()
  c.fillStyle = '#0a1626'; c.font = `700 46px ${head}`; c.fillText(card.ask, EDGE + 24, boxTop + 80); c.font = `600 38px ${type}`; let y = boxTop + 150
  for (const q of asked) { for (const line of q) { c.fillText(line, EDGE + 24, y); y += 50 } y += 20 }
  if (bars.naturalWidth) { const h = 300, w = h * bars.naturalWidth / bars.naturalHeight; c.drawImage(bars, W - EDGE + 10 - w, boxTop + box - h, w, h) }
  c.fillStyle = '#fff'; c.font = `700 38px ${head}`; c.fillText('BAĞYT', EDGE, H - 42)
}
