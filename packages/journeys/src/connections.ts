import type { Entry, Path } from './copy'
import type { Language, ReadingMode } from './model'

// A bridge is an editorial claim, not a tag match. Both directions share the
// explanation; neither opens, copies or merges another person's project.
const bridges: ReadonlyArray<[Path, Path, string, string]> = [
  ['guide','nature',
    'Когда пишешь о растении для гостя, как отличить то, что видно, от догадки о виде?',
    'Қонаққа өсімдік туралы айтқанда, көргеніңді оның түрі жайлы болжамнан қалай ажыратасың?'],
  ['guide','evidence',
    'Прежде чем назвать дату в аудиогиде, как проверить, что событие действительно состоялось?',
    'Аудиогидте күнін атамас бұрын оқиғаның шынымен болғанын қалай тексересің?'],
  ['guide','print',
    'Если экскурсию можно читать на бумаге, как рассчитать цену путеводителя для целой группы?',
    'Экскурсия мәтінін қағазға бассаң, бүкіл топқа жететін жолсілтеменің құнын қалай есептейсің?'],
  ['nature','print',
    'Если издать атлас двора, сколько экземпляров можно сделать на один и тот же бюджет?',
    'Аула атласын шығарсаң, бірдей қаржыға неше дана басып шығаруға болады?'],
  ['light','workshop',
    'На плане меняешь масштаб, на сцене двигаешь фигуру. Когда размер на самом деле меняется?',
    'Жоспарда масштабты өзгертесің, сахнада пішінді жылжытасың. Өлшем қай кезде шынымен өзгереді?'],
  ['workshop','evidence',
    'Где разместить подпись, чтобы её можно было прочитать, не перекрывая проход?',
    'Келуші жолды бөгемей оқи алуы үшін жазбаны қайда қояр едің?'],
  ['light','print',
    'Будет ли силуэт со сцены так же хорошо читаться на маленькой обложке?',
    'Сахнадағы сұлба шағын мұқабада да анық көріне ме?']
]

export function related(path: Path, lang: Language) {
  return bridges.flatMap(([left, right, ru, kk]) => left === path || right === path
    ? [{path: left === path ? right : left, reason: lang === 'kk' ? kk : ru}] : [])
}

export type Focus = {entry: Entry; path: Path}
export function startingPoint(mode: ReadingMode): Focus {
  if (mode === 'guided') return {entry:'interest', path:'nature'}
  if (mode === 'studio') return {entry:'goal', path:'print'}
  return {entry:'interest', path:'guide'}
}

// Deliberately limited to editorial identifiers, never serialize a typed
// query, project title, text, slot or history to the website or the backend.
export function parseFocus(value: unknown, entries: readonly Entry[], paths: readonly Path[]): Focus | undefined {
  if (typeof value !== 'string') return
  const parts = value.split(':')
  if (parts.length !== 2) return
  const entry = entries.find(e => e === parts[0])
  const path = paths.find(p => p === parts[1])
  if (entry && path) return {entry, path}
}
