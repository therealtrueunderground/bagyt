/** The data engineer's shift: the model is fine, the examples it learned from are not. */
import { useEffect, useMemo, useState } from 'react'
import { APPLES, belt, crates, judge, neighbours, photos, right, type Apple, type Crate, type Kind, type Photo } from './shift-model'
import type { WorkProps } from './shift'
import { coachApples } from './shift-coach'
import { Coach } from './shift-kit'

const every: readonly Apple[] = [...photos, ...Object.values(crates).flat(), ...belt]

export function ApplesShift({ lang, goal, left, spend, onEnd }: WorkProps) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  const [pictures, setPictures] = useState<ReadonlyMap<string, string>>(new Map()), [album, setAlbum] = useState<readonly Photo[]>(photos), [model, setModel] = useState<readonly Photo[]>(photos)
  const [checked, setChecked] = useState<readonly string[]>([]), [added, setAdded] = useState<readonly Crate[]>([]), [open, setOpen] = useState<string | null>(null), [asked, setAsked] = useState<string | null>(null), [say, setSay] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { let live = true; void import('./apple-paint').then(m => { if (live) setPictures(new Map(m.paintApples(every))) }).catch(() => undefined); return () => { live = false } }, [])
  const score = useMemo(() => right(model), [model]), first = useMemo(() => right(photos), []), trained = model === album
  const kind = (k: Kind) => k === 'ripe' ? t('спелое', 'піскен') : t('зелёное', 'көк'), looks: Record<Crate, string> = { red: t('Ещё красные', 'Тағы қызыл'), yellow: t('Жёлтые спелые', 'Піскен сары'), green: t('Ещё зелёные', 'Тағы көк') }
  const near = asked ? new Set(neighbours(model, belt.find(a => a.id === asked)!).map(p => p.id)) : null, chosen = open ? album.find(p => p.id === open) : undefined
  const picture = (a: Apple, size: number) => pictures.has(a.id) ? <img src={pictures.get(a.id)} width={size} height={size} alt="" draggable={false}/> : <i className="sa-blank" style={{ inlineSize: size, blockSize: size, background: a.truth === 'ripe' ? a.yellow > 70 ? '#e5bd3f' : '#bb2a26' : '#7ea33a' }}/>

  function ask(a: Apple) {
    const wrong = judge(model, a) !== a.truth; document.querySelector('.sa-album')?.scrollIntoView({ block: 'nearest' }); setAsked(asked === a.id ? null : a.id); setOpen(null)
    setSay(asked === a.id ? '' : wrong ? t(`Ошибка. Камера решила «${kind(judge(model, a))}», потому что так подписаны похожие фото. Они обведены в альбоме.`, `Қате. Камера «${kind(judge(model, a))}» деп шешті, өйткені ұқсас фотолар солай белгіленген. Олар альбомда қоршалған.`) : t('Верно. Похожие фото, по которым решала камера, обведены в альбоме.', 'Дұрыс. Камера шешім шығарған ұқсас фотолар альбомда қоршалған.'))
  }
  function check(p: Photo) {
    const wrong = p.label !== p.truth, sugar = p.truth === 'ripe' ? 13 : 8
    spend(APPLES.check); setChecked([...checked, p.id]); if (wrong) setAlbum(album.map(row => row.id === p.id ? { ...row, label: row.truth } : row))
    setSay(wrong ? t(`Сахара ${sugar} %: яблоко ${kind(p.truth)}, а подпись была «${kind(p.label)}». Подпись исправлена.`, `Қанты ${sugar} %: алма ${kind(p.truth)}, ал жазуы «${kind(p.label)}» еді. Жазуы түзетілді.`) : t(`Сахара ${sugar} %. Подпись верная.`, `Қанты ${sugar} %. Жазуы дұрыс.`))
  }
  function collect(which: Crate) {
    spend(APPLES.collect); setAdded([...added, which]); setAlbum([...album, ...crates[which]]); setAsked(null)
    setSay(t('Три новых фото добавлены. Камера узнает о них после обучения.', 'Үш жаңа фото қосылды. Камера олар туралы оқытудан кейін біледі.'))
  }
  function train() {
    const after = left - APPLES.train, next = right(album); spend(APPLES.train); setBusy(true); setAsked(null); setOpen(null); setSay(t('Камера учится на твоём альбоме…', 'Камера сенің альбомыңнан үйреніп жатыр…'))
    window.setTimeout(() => {
      setModel(album); setBusy(false)
      if (next < APPLES.goal && after > 0) { setSay(t(`Теперь верно ${next} из ${belt.length}. Нажми на ошибку и посмотри, на какие фото опиралась камера.`, `Енді ${belt.length} алманың ${next}-і дұрыс. Қатені басып, камера қай фотоларға сүйенгенін қара.`)); return }
      const good = next >= APPLES.goal, intime = good && after >= 0
      window.setTimeout(() => onEnd({
        lesson: !good ? album.some(p => p.label !== p.truth) ? 'apples-labels' : 'apples-gap' : checked.length > 5 || after < 0 ? 'apples-slow' : 'apples-clean',
        intime, stamp: good ? undefined : t('Не готово', 'Дайын емес'),
        title: intime ? t('Яблоки поехали в магазин', 'Алмалар дүкенге кетті') : good ? t('Камера исправлена, но погрузка прошла', 'Камера түзелді, бірақ тиеу өтіп кетті') : t('Машина уехала с перепутанными ящиками', 'Көлік шатасқан жәшіктермен кетті'),
        story: t(`Было верно ${first} из ${belt.length}, стало ${next} из ${belt.length}. Саму модель ты не менял, только примеры.`, `${belt.length} алманың ${first}-і дұрыс еді, енді ${next}. Модельдің өзін өзгертпедің, тек мысалдарды түзедің.`),
        facts: [{ what: t('Проверено фото', 'Тексерілген фото'), much: String(checked.length) }, { what: t('Добавлено фото', 'Қосылған фото'), much: String(added.length * 3) }, { what: t('Верно теперь', 'Енді дұрысы'), much: `${next}/${belt.length}` }],
        trick: !good ? t('Ошибок было две: неверные подписи и жёлтые спелые яблоки, которых в альбоме нет. Начни с ошибки на ленте: она показывает, какие фото сбили камеру.', 'Қате екеу еді: жазуы бұрыс фотолар және альбомда жоқ піскен сары алмалар. Таспадағы қатеден баста: ол камераны қай фото шатастырғанын көрсетеді.')
          : checked.length > 5 ? t(`Ты проверил ${checked.length} фото. Быстрее идти от ошибки: открой неверно отсортированное яблоко, и сразу видно, какие подписи его сбили.`, `${checked.length} фото тексердің. Қатеден бастаған тезірек: бұрыс сұрыпталған алманы ашсаң, оны қай жазу шатастырғаны бірден көрінеді.`)
          : t('Модель знает только то, что ей показали. Неверная подпись учит её ошибке, а чего в альбоме нет, того она не узнаёт. Поэтому инженеры данных сначала смотрят на примеры, а не на модель.', 'Модель өзіне көрсетілгенді ғана біледі. Қате жазу оны қателесуге үйретеді, ал альбомда жоқ нәрсені ол танымайды. Сондықтан деректер инженерлері алдымен модельге емес, мысалдарға қарайды.'),
      }), good ? 1500 : 900)
    }, 1100)
  }
  const crate = (k: Kind) => <div className="sa-crate" data-crate={k}><h3>{k === 'ripe' ? t('В магазин', 'Дүкенге') : t('В отход', 'Қалдыққа')}</h3><ul>{belt.filter(a => judge(model, a) === k).map(a => <li key={a.id}><button type="button" data-apple={a.id} data-wrong={a.truth !== k || undefined} aria-pressed={asked === a.id} disabled={busy} onClick={() => ask(a)}
    aria-label={t(`${kind(a.truth)} яблоко, ${a.truth === k ? 'верно' : 'ошибка'}`, `${kind(a.truth)} алма, ${a.truth === k ? 'дұрыс' : 'қате'}`)}>{picture(a, 56)}</button></li>)}</ul></div>
  return <div className="sl sa" data-apples-shift={score} data-busy={busy || undefined}>
    <Coach kk={lang === 'kk'} goal={goal} tip={busy || score >= APPLES.goal || left <= 0 ? null : coachApples(t, { model, album, checked, asked, open, own: id => photos.some(p => p.id === id), goal: APPLES.goal })}/>
    <div className="sa-belt"><p className="sl-seen">{t(`Камера верно решила ${score} из ${belt.length}. Нужно ${APPLES.goal}.`, `Камера ${belt.length} алманың ${score}-ін дұрыс шешті. ${APPLES.goal} керек.`)}</p>{crate('ripe')}{crate('green')}</div>
    <div className="sl-desk">
      <h2>{t('Фото, на которых училась камера', 'Камера үйренген фотолар')}</h2>
      <ul className="sa-album">{album.map(p => <li key={p.id}><button type="button" data-photo={p.id} data-near={near?.has(p.id) || undefined} data-checked={checked.includes(p.id) || undefined} aria-pressed={open === p.id} disabled={busy} onClick={() => { setOpen(p.id); setSay('') }}>{picture(p, 60)}<span data-kind={p.label}>{kind(p.label)}</span></button></li>)}</ul>
      <div className="sl-tool"><div>
        {chosen && <button type="button" data-apple-check disabled={busy || checked.includes(chosen.id) || !photos.some(p => p.id === chosen.id)} onClick={() => check(chosen)}>{checked.includes(chosen.id) ? t('Уже проверено', 'Тексерілді') : t('Измерить сахар', 'Қантын өлшеу')} <small>{APPLES.check} {t('мин', 'мин')}</small></button>}
        <button type="button" className="sh-main" data-apple-train disabled={busy || trained} onClick={train}>{t('Обучить заново', 'Қайта оқыту')} <small>{APPLES.train} {t('мин', 'мин')}</small></button></div>
        <p className="sl-say" role="status">{say || (chosen ? '' : t('Нажми на яблоко на ленте или на фото в альбоме.', 'Таспадағы алманы не альбомдағы фотоны бас.'))}</p></div>
      <div className="sa-more"><h3>{t('Доснять в саду', 'Бақта қосымша түсіру')}</h3><div>{(['red', 'yellow', 'green'] as const).map(which => <button key={which} type="button" data-crate-add={which} disabled={busy || added.includes(which)} onClick={() => collect(which)}>{looks[which]} <small>{APPLES.collect} {t('мин', 'мин')}</small></button>)}</div></div>
    </div>
  </div>
}
