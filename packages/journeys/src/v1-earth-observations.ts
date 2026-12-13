import type { Language } from './model'
import type { V1NodeId } from './v1-graph'

export type RoleProps = {
  lang: Language
  fresh?: boolean
  onExplore: (id: V1NodeId, finding?: Record<Language, string>) => void
}

// These are synthetic observations, not data from the linked institutions.
// Depth below a common level surface; only the middle contact is initially hidden.
export const cores = { left: 2, middle: 5, right: 6, bottom: 8 } as const

export type CoreView = {depth:number|null; opened:boolean}
export function isCoreView(value: unknown): value is CoreView {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2) return false
  const v = value as CoreView
  return typeof v.opened === 'boolean' &&
    (v.depth === null || Number.isInteger(v.depth) && v.depth > 0 && v.depth < cores.bottom)
}

export function contactReport(estimate: number | undefined, opened: boolean) {
  const guess = estimate === undefined ? (cores.left + cores.right) / 2 : estimate
  const label = estimate === undefined
    ? { ru:'По прямой между краями', kk:'Екі шетті түзу сызықпен қоссақ' }
    : { ru:'Моя оценка в середине', kk:'Орта тұсына берген бағам' }
  if (!Number.isInteger(guess) || guess <= 0 || guess >= cores.bottom) throw new RangeError('Invalid core depth')
  const difference = Math.abs(cores.middle - guess)
  const check = !opened
    ? { ru:'Это предположение, средней записи пока нет.', kk:'Бұл жорамал ғана, ортадағы жазба әлі ашылмады.' }
    : {
      ru:'Журнал: ' + cores.middle + ' м. Расхождение: ' + difference + ' м. Между скважинами границу всё ещё нужно проверять.',
      kk:'Журналда ' + cores.middle + ' м. Айырмасы: ' + difference + ' м. Ұңғымалардың арасындағы шекараны әлі де тексеру керек.'
    }
  return {
    guess, label, difference: opened ? difference : undefined, check,
    finding: {
      ru:'Учебный разрез. Глина начинается на глубине ' + cores.left + ' и ' + cores.right + ' м по краям. ' + label.ru + ': ' + guess + ' м. ' + check.ru,
      kk:'Оқу қимасы. Екі шетінде саз ' + cores.left + ' және ' + cores.right + ' м тереңдіктен басталады. ' + label.kk + ': ' + guess + ' м. ' + check.kk
    }
  }
}

// Two aligned, equal-area, 4 × 3 classroom grids. W = water, L = land.
// The second date's field notes cover exactly the cells hidden on the image.
// A field note stops contributing when deselected. No probabilistic confidence
// is inferred: bounds follow solely from the number of obscured whole cells.
export const june = 'LWWLLWWWLLLL'
const july =      'L??LLWW?LLW?'
const field =     'LWWLLWWWLLWL'
const cellArea = 100

// Synthetic, co-registered channels for the SAME July image. A shore
// observation cannot create an optical measurement behind a cloud.
// Values are reflected fractions in percent, not Landsat data.
export const julyBands = [
  [9,32], null, null, [14,20],
  [8,15], [8,2], [15,4], null,
  [11,28], [12,17], [18,7], null,
] as const
export const bandViews = ['green','infrared','difference'] as const
export type BandView = typeof bandViews[number]
export const waterIndex = 5
export type LakeView = {checked:number[]; channel:BandView; point:number; include:boolean}

export function isLakeView(value: unknown): value is LakeView {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 4) return false
  const v = value as LakeView
  return Array.isArray(v.checked) && v.checked.length <= 4 &&
    v.checked.every(i=>Number.isInteger(i) && july[i] === '?') && new Set(v.checked).size === v.checked.length &&
    bandViews.includes(v.channel) && Number.isInteger(v.point) && v.point !== waterIndex && !!julyBands[v.point] &&
    typeof v.include === 'boolean'
}

// Each pixel is the vector (G, NIR). Project it onto (1,0), (0,1)
// or (1,-1); the last projection is measured in percentage points.
export function bandComparison(channel: BandView, point: number) {
  if (!bandViews.includes(channel) || !Number.isInteger(point) || point === waterIndex || !julyBands[point])
    throw new RangeError('Invalid pixel comparison')
  const values = julyBands.map(pixel => pixel && (channel === 'green' ? pixel[0] :
    channel === 'infrared' ? pixel[1] : pixel[0] - pixel[1]))
  const water = values[waterIndex]!, sample = values[point]!
  const target = july[point] === 'W' ? 'W' : 'L'
  const caption = (lang: Language) => {
    const t = (ru:string, kk:string) => lang === 'ru' ? ru : kk
    const name = channel === 'green' ? t('Зелёный канал','Жасыл арна') :
      channel === 'infrared' ? t('Ближний ИК','Жақын инфрақызыл арна') :
      t('Зелёный минус ближний ИК','Жасыл арнадан жақын инфрақызыл арнаны азайтсақ')
    const unit = channel === 'difference' ? t(' п. п.', ' пайыздық тармақ') : ' %'
    return name + ': ' + t('вода','су') + ' №' + (waterIndex+1) + ' = ' + water + unit + ', ' +
      (target === 'W' ? t('вода','су') : t('суша','құрлық')) + ' №' + (point+1) + ' = ' + sample + unit + (unit.endsWith('.') ? '' : '.')
  }
  return {values,water,sample,target,caption:{ru:caption('ru'),kk:caption('kk')}}
}

function count(cells: string, kind: string) {
  return Array.from(cells).filter(cell => cell === kind).length
}

export function lakeReport(selected: readonly number[], comparison?: ReturnType<typeof bandComparison>) {
  const cells = Array.from(july, (cell, i) => {
    const masked = cell === '?'
    return { masked, value: masked && selected.includes(i) ? field.charAt(i) : cell }
  })
  const visible = cells.map(cell => cell.value).join('')
  const reference = count(june, 'W') * cellArea
  const min = count(visible, 'W') * cellArea
  const remaining = count(visible, '?')
  const max = min + remaining * cellArea
  const range = min === max ? String(min) : min + '–' + max
  // Both lower and upper bounds must be on the same side to claim a change.
  // The worked example permits a greater area or an inconclusive comparison.
  const increase = min > reference
  const conclusion = increase
    ? { ru:'Вода занимает больше места. Это не измерение глубины.', kk:'Су алып жатқан аудан ұлғайды. Бұл тереңдікті көрсетпейді.' }
    : { ru:'Пока нельзя утверждать, что площадь выросла.', kk:'Аудан ұлғайды деуге әзірге дәлел жетпейді.' }
  return {
    cells, reference, min, max, remaining, range, increase, conclusion,
    finding: {
      ru:'Учебная карта. Площадь воды в июне: ' + reference + ' м², в июле: ' + range + ' м². Непроверенных клеток: ' + remaining + '. ' + conclusion.ru +
        (comparison ? ' ' + comparison.caption.ru + ' Под облаками сигнала от поверхности нет. Там нужна проверка с берега.' : ''),
      kk:'Оқу картасы. Су ауданы маусымда ' + reference + ' м², шілдеде ' + range + ' м². Тексерілмеген торкөз саны: ' + remaining + '. ' + conclusion.kk +
        (comparison ? ' ' + comparison.caption.kk + ' Бұлттың астындағы жер бетінен сигнал түспейді. Ол жерді жағадан тексеру керек.' : '')
    }
  }
}
