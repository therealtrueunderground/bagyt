/** "Show it at home": the card is put together here, looked at and sent by the person themself. */
import { useEffect, useMemo, useRef, useState } from 'react'
import joy from './media/bars/joy.webp'
import { savePicture, sharePicture, shareWay } from './share'
import { MOST, cardOf, cardText, tried } from './shift-card-model'
import { drawCard } from './shift-card-draw'
import { rows, type Lang } from './shift-list'
import type { ShiftId, ShiftRecord } from './shift-model'

export function ParentCard({ lang, records }: { lang: Lang; records: Partial<Record<ShiftId, ShiftRecord>> }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  const all = useMemo(() => tried(records), [records]), [chosen, choose] = useState<readonly ShiftId[]>(() => all.slice(0, MOST)), [tongue, speak] = useState<Lang>(lang)
  const card = useMemo(() => cardOf(records, chosen, tongue), [records, chosen, tongue]), text = cardText(card), way = useMemo(shareWay, [])
  const canvas = useRef<HTMLCanvasElement>(null), queue = useRef(Promise.resolve()), [ready, setReady] = useState<string | null>(null), [said, say] = useState('')
  // Drawings wait for each other: two quick changes must not mix on one canvas.
  useEffect(() => { let live = true; setReady(null); queue.current = queue.current.then(() => live && canvas.current ? drawCard(canvas.current, card, joy) : undefined).then(() => { if (live) setReady(text) }, () => { if (live) say(t('Картинка не получилась. Текст можно скопировать.', 'Сурет шықпады. Мәтінін көшіруге болады.')) }); return () => { live = false } }, [card])
  const picture = () => new Promise<Blob>((done, fail) => canvas.current!.toBlob(blob => blob ? done(blob) : fail(new Error('no picture')), 'image/png')), name = tongue === 'kk' ? 'bagyt-auysymdar.png' : 'bagyt-smeny.png'
  const act = (work: () => Promise<string>) => () => { say(''); void work().then(say, () => say(t('Не получилось. Попробуй ещё раз.', 'Болмады. Тағы бір рет байқап көр.'))) }
  const send = act(async () => { const end = await sharePicture(await picture(), name, card.title, text); if (end === 'failed') throw new Error(end); return end === 'closed' ? t('Ничего не отправлено.', 'Ештеңе жіберілген жоқ.') : '' })
  const save = act(async () => { savePicture(await picture(), name); return t('Картинка сохранена в загрузки.', 'Сурет жүктеулерге сақталды.') })
  const copy = act(async () => { await navigator.clipboard.writeText(text); return t('Текст скопирован.', 'Мәтін көшірілді.') })
  const full = chosen.length >= MOST
  return <section className="shc" aria-labelledby="shc-title" data-parent-card={chosen.length}>
    <div className="shc-side"><h2 id="shc-title">{t('Покажи дома', 'Үйдегілерге көрсет')}</h2>
      <p>{t('Карточка расскажет, что ты пробуешь, и подскажет родителям, о чём спросить. Оценок, опозданий и твоих заметок в ней нет.', 'Карточка нені байқап жүргеніңді айтады, ата-анаңа не сұрауға болатынын ұсынады. Онда баға да, кешігу де, жазбаларың да жоқ.')}</p>
      {all.length > 1 && <fieldset><legend>{all.length > MOST ? t(`Что показать, до ${MOST} смен`, `Нені көрсетеміз, ${MOST} ауысымға дейін`) : t('Что показать', 'Нені көрсетеміз')}</legend>{all.map(id => { const on = chosen.includes(id); return <label key={id}><input type="checkbox" data-card-shift={id} checked={on} disabled={on ? chosen.length === 1 : full} onChange={() => choose(on ? chosen.filter(x => x !== id) : [...chosen, id])}/><span>{rows[id].role[lang]}</span></label> })}</fieldset>}
      <fieldset className="shc-lang"><legend>{t('Язык карточки', 'Карточканың тілі')}</legend>{([['ru', 'Русский'], ['kk', 'Қазақша']] as const).map(([one, label]) => <label key={one}><input type="radio" name="shc-lang" data-card-lang={one} checked={tongue === one} onChange={() => speak(one)}/><span lang={one}>{label}</span></label>)}</fieldset>
      <div className="shc-go">{way !== 'none' && <button type="button" className="sh-main" data-card-send disabled={!ready} onClick={send}>{t('Отправить', 'Жіберу')}</button>}
        {way !== 'app' && <button type="button" className={way === 'none' ? 'sh-main' : undefined} data-card-save disabled={!ready} onClick={save}>{t('Сохранить картинку', 'Суретті сақтау')}</button>}
        <button type="button" data-card-copy onClick={copy}>{t('Скопировать текст', 'Мәтінін көшіру')}</button></div>
      <p className="shc-said" role="status">{said}</p></div>
    <canvas ref={canvas} role="img" aria-label={text} lang={tongue} data-card-ready={ready === text || undefined}/>
  </section>
}
