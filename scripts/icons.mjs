// Draws the icon once and writes every size of it: Android, Windows, Linux, the installed web application.
//
//   PLAYWRIGHT_PACKAGE=/path/to/playwright-core node scripts/icons.mjs [winter]     needs ImageMagick
//
// The picture is scripts/icons/<name>.html, 108 x 108 dp as Android wants it: the launcher shows the middle 72 and cuts it
// to its own shape, so the sky and the snow leopard are separate layers and nothing important stands near the edge.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..'), name = process.argv[2] ?? 'winter', temp = mkdtempSync(join(tmpdir(), 'bagyt-icons-'))
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PACKAGE ?? 'playwright-core')
const magick = (...args) => execFileSync('magick', args.map(String)), at = (...path) => join(root, ...path), made = file => join(temp, file + '.png')
const head = `data:image/webp;base64,${readFileSync(at('scripts/icons', name + '-head.webp')).toString('base64')}`, page = readFileSync(at('scripts/icons', name + '.html'), 'utf8').replaceAll('HEAD', head)

try {
  const browser = await chromium.launch({ channel: 'chromium' }), tab = await browser.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 2 }), errors = []
  tab.on('pageerror', e => errors.push(e.message))
  for (const [file, layers] of [['whole', 'bg,fg'], ['background', 'bg'], ['foreground', 'fg']]) {
    await tab.goto('about:blank'); await tab.setContent(page.replace('LAYERS', layers)); await tab.waitForTimeout(500); await tab.screenshot({ path: made(file), omitBackground: true })
  }
  await browser.close(); if (errors.length) throw new Error(errors.join('\n'))
  // A layer that is empty or the same as another one means that the page did not draw.
  const looks = ['whole', 'background', 'foreground'].map(file => execFileSync('magick', [made(file), '-format', '%[fx:round(mean.r*999)]-%[fx:round(standard_deviation*999)]', 'info:'], { encoding: 'utf8' }))
  if (new Set(looks).size !== 3 || looks.some(look => look.endsWith('-0'))) throw new Error('Layers look wrong: ' + looks.join(' '))
  // What is seen of the 108: the middle 72.
  magick(made('whole'), '-crop', '1440x1440+360+360', '+repage', '-alpha', 'off', made('square'))
  const cut = (shape, file) => magick(made('square'), '(', '-size', '1440x1440', 'xc:black', '-fill', 'white', '-draw', shape, ')', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', made(file))
  cut('roundrectangle 0,0 1439,1439 320,320', 'rounded'); cut('circle 719.5,719.5 719.5,0', 'circle')
  const write = (file, size, ...path) => magick(made(file), '-filter', 'Lanczos', '-resize', `${size}x${size}`, '-strip', '-define', 'png:compression-level=9', at(...path))

  const res = 'apps/mobile/src-tauri/gen/android/app/src/main/res'
  for (const [density, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    write('rounded', 48 * k, res, 'mipmap-' + density, 'ic_launcher.png'); write('circle', 48 * k, res, 'mipmap-' + density, 'ic_launcher_round.png')
    // No one-colour layer: with it a phone that tints icons would turn the snow leopard into a grey shape.
    for (const layer of ['background', 'foreground']) write(layer, 108 * k, res, 'mipmap-' + density, `ic_launcher_${layer}.png`)
  }
  for (const app of ['desktop', 'mobile']) {
    write('rounded', 512, 'apps', app, 'src-tauri/icons/app.png')
    magick(made('rounded'), '-filter', 'Lanczos', '-define', 'icon:auto-resize=256,128,64,48,32,24,16', '-strip', at('apps', app, 'src-tauri/icons/app.ico'))
  }
  for (const size of [192, 512]) write('rounded', size, 'apps/web/public', `icon-${size}.png`)
  write('square', 180, 'apps/web/public/apple-touch-icon.png')
  // A maskable icon keeps the middle 80%, more than Android does, so the whole picture goes in.
  magick(made('whole'), '-crop', '1720x1720+220+220', '+repage', '-alpha', 'off', '-filter', 'Lanczos', '-resize', '512x512', '-strip', at('apps/web/public/icon-maskable.png'))
  magick(made('rounded'), '-filter', 'Lanczos', '-resize', '64x64', '-quality', '92', at('packages/workspace/src/media/winter/icon.webp'))
  console.log('Icon: ' + name)
} finally { rmSync(temp, { recursive: true, force: true }) }
