import type { Language } from './model'
import type { V1NodeId } from './v1-graph'

export type RoleProps = {
  lang: Language
  onExplore: (id: V1NodeId, finding?: Record<Language, string>) => void
}

// These are synthetic observations, not data from the linked institutions.
// Depth below a common level surface; only the middle contact is initially hidden.
export const cores = { left: 2, middle: 5, right: 6, bottom: 8 } as const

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

function count(cells: string, kind: string) {
  return Array.from(cells).filter(cell => cell === kind).length
}

export function lakeReport(selected: readonly number[]) {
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
      ru:'Учебная карта. Площадь воды в июне: ' + reference + ' м², в июле: ' + range + ' м². Непроверенных клеток: ' + remaining + '. ' + conclusion.ru,
      kk:'Оқу картасы. Су ауданы маусымда ' + reference + ' м², шілдеде ' + range + ' м². Тексерілмеген торкөз саны: ' + remaining + '. ' + conclusion.kk
    }
  }
}
