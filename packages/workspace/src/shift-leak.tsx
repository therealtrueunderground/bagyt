/** The security shift: the diary opens at eight, an AI helper wrote it overnight, and somebody has to try the doors before strangers do. */
import { useEffect, useRef, useState } from 'react'
import { coachLeak } from './shift-coach'
import { Coach, SoundButton, calm, many, useAlive, useSound } from './shift-kit'
import type { WorkProps } from './shift'
import type { LeakScene } from './leak-scene'
import { LEAK, blank, fixOrder, holds, reviewLeak, spotText, spots, type Fix, type Spot } from './leak-model'

export function LeakShift({ lang, goal, round, left, spend, onEnd }: WorkProps) {
  const kk = lang === 'kk', t = (ru: string, kz: string) => kk ? kz : ru, min = t('мин', 'мин')
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<LeakScene | null>(null), { alive, after } = useAlive(), sound = useSound(), over = useRef(false)
  const [has3d, setHas3d] = useState(true), [busy, setBusy] = useState(true), [work, setWork] = useState(blank), [spot, setSpot] = useState<Spot>('marks'), [typed, setTyped] = useState(false), [open, setOpen] = useState(false)
  useEffect(() => {
    void import('./leak-scene').then(({ leakScene }) => { if (!alive.current || !canvas.current) return; scene.current = leakScene(canvas.current, calm(), sound.play); setBusy(false) }).catch(() => { if (alive.current) { setHas3d(false); setBusy(false) } })
    return () => { scene.current?.dispose(); scene.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one scene for one shift
  }, [])
  const text = spotText[spot], now = work[spot], ok = holds(round, spot, now.fix), code = text.code[now.fix ?? (ok ? 'right' : 'bad')], tried = spots.filter(s => work[s].tries).length
  const change = (s: Spot, part: Partial<typeof now>) => setWork(all => ({ ...all, [s]: { ...all[s], ...part } }))
  function choose(next: Spot) { setSpot(next); setTyped(false); scene.current?.focus(next); sound.play()?.tap() }
  function attempt() {
    setBusy(true); setTyped(true); spend(LEAK.attempt)
    const then = () => { setBusy(false); change(spot, { seen: ok ? 'shut' : 'open', tries: now.tries + 1 }) }
    if (scene.current) scene.current.attempt(spot, ok, then); else after(250, then)
  }
  function mend(fix: Fix) { spend(LEAK.fix); setTyped(false); change(spot, { fix, seen: null, repairs: now.repairs + 1 }); scene.current?.mend(spot) }
  function release() {
    const { kind, open: leaks, needless, unproved } = reviewLeak(round, work, left), first = leaks[0]; setBusy(true); setTyped(false); setOpen(true)
    const end = () => {
      if (over.current) return
      over.current = true
      const wrong = first && work[first].fix, names = (list: readonly Spot[]) => list.map(s => spotText[s].name[lang].toLowerCase()).join(', ')
      onEnd({
        lesson: `leak-${kind}`, intime: !first && left >= 0, ...(first && { stamp: t('Утечка', 'Дерек тарап кетті') }),
        title: first ? t('Чужие данные ушли из дневника', 'Күнделіктен бөтен деректер тарап кетті') : left < 0 ? t('Дневник закрыт, но школа ждала', 'Күнделік қорғалды, бірақ мектеп күтіп қалды') : t('Дневник открыт, чужих внутри нет', 'Күнделік ашылды, ішінде бөтен адам жоқ'),
        story: first ? spotText[first].harm[lang] + (leaks.length > 1 ? ' ' + t(`Открытыми остались ещё: ${names(leaks.slice(1))}.`, `Тағы ашық қалғаны: ${names(leaks.slice(1))}.`) : '') : unproved.length ? t(`Дыр не осталось, но это выяснилось уже при людях. Без повторной проверки ушли: ${names(unproved)}.`, `Осал жер қалмады, бірақ бұл күнделік ашылғаннан кейін ғана белгілі болды. Қайта тексерілмегені: ${names(unproved)}.`) : t('412 учеников вошли в дневник. Каждый видит только свою страницу.', '412 оқушы күнделікке кірді. Әрқайсысы тек өз парағын көреді.'),
        facts: [{ what: t('Дыр закрыто', 'Жабылған осал жер'), much: t(`${4 - leaks.length} из 4`, `4-тен ${4 - leaks.length}`) }, { what: t('Попыток взлома', 'Бұзып көру'), much: String(spots.reduce((n, s) => n + work[s].tries, 0)) }, { what: t('Осталось минут', 'Қалған минут'), much: String(Math.max(0, left)) }],
        trick: first ? (wrong && wrong !== 'right' ? t('Правка была, но дыра осталась. ', 'Түзету болды, бірақ осал жер қалды. ') + spotText[first].still[wrong][lang] + ' ' : '') + spotText[first].trick[lang]
          : kind === 'unproved' ? t('После правки повтори ту же попытку. Правка, которую не проверили, похожа на замок, который не подёргали.', 'Түзеткеннен кейін сол әрекетті қайтала. Тексерілмеген түзету тартып көрмеген құлыпқа ұқсайды.')
          : needless ? t('Все дыры закрыты, но одно место было исправным, а на него ушли минуты. Сначала попытка, потом правка: так видно, где чинить.', 'Барлық осал жер жабылды, бірақ бір жер онсыз да дұрыс еді, оған уақыт кетті. Алдымен байқап көр, кейін түзет: сонда нені жөндеу керегі көрінеді.')
          : left < 0 ? t('Безопасность проверяют до назначенного часа. Когда времени мало, начинают с мест, где лежит больше всего чужих данных.', 'Қауіпсіздікті белгіленген сағатқа дейін тексереді. Уақыт аз болса, бөтен дерек ең көп жатқан жерден бастайды.')
          : t('Ты сделал полный круг в каждом месте: попытка, правка, та же попытка ещё раз. Код от помощника с ИИ работает, но дыры в нём не видны, пока не попробуешь войти как чужой.', 'Әр жерде толық айналым жасадың: байқап көру, түзету, сол әрекетті қайталау. ЖИ көмекшісі жазған код жұмыс істейді, бірақ бөтен адам болып кіріп көрмейінше, осал жері көрінбейді.'),
      })
    }
    if (scene.current) scene.current.open(leaks, end); else after(250, end)
  }
  const mark = (s: Spot) => work[s].seen === 'open' ? 'open' : work[s].seen === 'shut' ? 'shut' : work[s].fix ? 'fixed' : undefined
  const state = (s: Spot) => ({ open: t('дыра', 'осал'), shut: t('держит', 'берік'), fixed: t('не проверено', 'тексерілмеді') })[mark(s)!] ?? t('не смотрели', 'қаралмады')
  return <div className="sl se" data-leak-shift data-busy={busy || undefined} data-spot={spot}>
    <Coach kk={kk} goal={goal} tip={busy ? null : coachLeak(t, { list: spots, work, spot })}/>
    <div className="sl-scene se-scene"><canvas ref={canvas} role="img" aria-label={t('Архив с ящиками. За стойкой робот, который выполняет команды буквально.', 'Жәшіктері бар мұрағат. Үстел артында бұйрықты сөзбе-сөз орындайтын робот тұр.')}/>
      {!has3d && <p>{t('3D здесь недоступно. Всё, что видит посетитель, показано в окне браузера.', 'Мұнда 3D қолжетімсіз. Келуші көретіннің бәрі браузер терезесінде берілген.')}</p>}
      <SoundButton kk={kk} loud={sound.loud} flip={sound.flip}/></div>
    <div className="sl-desk">
      <div className="se-spots" role="group" aria-label={t('Что написал помощник', 'Көмекші не жазды')}>{spots.map(s => <button key={s} type="button" data-leak={s} data-mark={mark(s)} aria-pressed={spot === s} disabled={busy} onClick={() => choose(s)}><b>{spotText[s].name[lang]}</b><small>{state(s)}</small></button>)}</div>
      <p className="se-asks">{text.asks[lang]}</p>
      <div className="se-window" data-mark={!busy && typed ? now.seen : undefined}>
        <p className="se-address" data-typed={typed || undefined}>{typed || now.seen ? text.address[lang] : t('Здесь появится то, что введёшь ты', 'Сен енгізген мәтін осында шығады')}</p>
        <p className="se-page" role="status">{busy && typed ? t('Сервер выполняет…', 'Сервер орындап жатыр…') : now.seen === 'open' ? <><b>{t('Открылось чужое', 'Бөтен дерек ашылды')}</b>{text.bad[lang]}{now.fix && now.fix !== 'right' && <em>{text.still[now.fix][lang]}</em>}</> : now.seen === 'shut' ? <><b>{t('Держит', 'Берік тұр')}</b>{text.good[lang]}</> : now.fix ? t('Код изменён. Помогло ли, покажет та же попытка.', 'Код өзгертілді. Көмектескенін сол әрекетті қайталау көрсетеді.') : t('Попробуй войти так, как это сделал бы чужой.', 'Бөтен адам қалай істесе, солай кіріп көр.')}</p></div>
      <button type="button" className="se-try" data-leak-try disabled={busy} onClick={attempt}>{now.fix && !now.seen ? t('Повторить: ', 'Қайталау: ') : ''}{text.attempt[lang]} <small>{LEAK.attempt} {min}</small></button>
      <ol className="se-code" aria-label={t('Код на учебном языке', 'Оқу тіліндегі код')} key={spot + now.fix}>{code.lines.map((line, i) => <li key={i} data-hot={i === code.mark && now.seen === 'open' || undefined} data-new={now.fix && i === code.mark || undefined}>{line[lang]}</li>)}</ol>
      {(now.seen === 'open' || now.seen === null) && <fieldset className="se-fix" disabled={busy}><legend>{t('Как исправить?', 'Қалай түзетеміз?')} <small>{LEAK.fix} {min}</small></legend>{fixOrder(round, spot).map(f => <button key={f} type="button" data-leak-fix={f} disabled={now.fix === f} onClick={() => mend(f)}>{text.fix[f][lang]}</button>)}</fieldset>}
      <div className="so-go"><button type="button" className="sh-main" data-leak-open disabled={busy || open} onClick={release}>{t('Открыть дневник для школы', 'Күнделікті мектепке ашу')}</button>
        <p>{tried < spots.length ? t(`Проверено мест: ${tried} из ${spots.length}.`, `Тексерілген жер: ${spots.length}-тен ${tried}.`) : t(`Все ${spots.length} ${many(spots.length, 'место', 'места', 'мест')} осмотрены.`, `${spots.length} жердің бәрі қаралды.`)}</p></div>
    </div>
  </div>
}
