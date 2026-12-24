/** The fact-checker's shift: a story goes out in ten minutes. Every paper here is real; only the draft and the post are made up. */
import { useState } from 'react'
import canyon from './media/home/charyn.webp'
import { NEWS, claims, papers, printed, ruling, type Claim, type Mark, type Paper } from './shift-model'
import type { WorkProps } from './shift'
import { coachNews } from './shift-coach'
import { Coach } from './shift-kit'

export function NewsShift({ lang, goal, left, spend, onEnd }: WorkProps) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  const [read, setRead] = useState<readonly Paper[]>([]), [open, setOpen] = useState<Paper | null>(null), [marks, setMarks] = useState<Partial<Record<Claim, Mark>>>({}), [at, setAt] = useState<Claim>('park')
  const said: Record<Claim, string> = {
    park: t('Чарынский национальный парк создан в 2004 году.', 'Шарын ұлттық паркі 2004 жылы құрылды.'), heritage: t('ЮНЕСКО внесла его в список Всемирного наследия.', 'ЮНЕСКО оны Дүниежүзілік мұра тізіміне енгізді.'),
    summer: t('На фото: каньон этим летом.', 'Фотода: шатқалдың осы жаздағы көрінісі.'), deeper: t('Он глубже Гранд-Каньона.', 'Ол Гранд-Каньоннан терең.'),
  }
  const better: Record<Claim, string> = {
    park: t('Чарынский национальный парк создан в 2004 году.', 'Шарын ұлттық паркі 2004 жылы құрылды.'), heritage: t('В 2018 году ЮНЕСКО включила его в сеть биосферных резерватов.', '2018 жылы ЮНЕСКО оны биосфералық резерваттар желісіне қосты.'),
    summer: t('Фото из архива, опубликовано в 2019 году.', 'Мұрағат фотосы, 2019 жылы жарияланған.'), deeper: t('Его стены поднимаются на 150–300 метров.', 'Оның қабырғаларының биіктігі 150–300 метр.'),
  }
  const docs: Record<Paper, { name: string; text: string; href?: string; from: string }> = {
    decree: { name: t('Постановление Правительства № 213', 'Үкіметтің № 213 қаулысы'), text: t('23 февраля 2004 года. Создать государственное учреждение «Чарынский государственный национальный природный парк».', '2004 жылғы 23 ақпан. «Шарын мемлекеттік ұлттық табиғи паркі» мемлекеттік мекемесі құрылсын.'), href: 'https://adilet.zan.kz/rus/docs/P040000213_', from: 'adilet.zan.kz' },
    unesco: { name: t('Карточка ЮНЕСКО', 'ЮНЕСКО карточкасы'), text: t('Чарын, Казахстан. Биосферный резерват программы «Человек и биосфера», 2018 год. Это не список Всемирного наследия: у него другие правила и другие объекты.', 'Шарын, Қазақстан. «Адам және биосфера» бағдарламасының биосфералық резерваты, 2018 жыл. Бұл Дүниежүзілік мұра тізімі емес: оның ережесі де, нысандары да бөлек.'), href: 'https://www.unesco.org/en/mab/charyn', from: 'unesco.org' },
    photo: { name: t('Карточка фотографии', 'Фотосурет карточкасы'), text: t('Автор kalpaktravel. Снимок опубликован на Flickr 2 июля 2019 года, лицензия CC BY 2.0.', 'Авторы kalpaktravel. Сурет Flickr-де 2019 жылғы 2 шілдеде жарияланған, лицензиясы CC BY 2.0.'), href: 'https://commons.wikimedia.org/wiki/File:Kazakhstan,_Charyn_Canyon.jpg', from: 'commons.wikimedia.org' },
    depth: { name: t('Глубина двух каньонов', 'Екі шатқалдың тереңдігі'), text: t('Чарын: пропасти глубиной от 150 до 300 метров (акимат Кегенского района). Гранд-Каньон: в среднем 1,6 километра (Служба национальных парков США).', 'Шарын: тереңдігі 150-ден 300 метрге дейін (Кеген ауданының әкімдігі). Гранд-Каньон: орта есеппен 1,6 километр (АҚШ Ұлттық парктер қызметі).'), href: 'https://www.nps.gov/grca/learn/management/statistics.htm', from: 'gov.kz, nps.gov' },
    blog: { name: t('Пост, который все пересылают', 'Жұрт бөлісіп жатқан жазба'), text: t('«Чарын глубже Гранд-Каньона и входит в наследие ЮНЕСКО! Это знают все!» 48 тысяч лайков, ссылок нет.', '«Шарын Гранд-Каньоннан терең және ЮНЕСКО мұрасына кіреді! Мұны бәрі біледі!» 48 мың лайк, сілтеме жоқ.'), from: t('выдуман для задания', 'тапсырма үшін ойдан құрастырылған') },
  }
  const act: Record<Mark, string> = { keep: t('Печатать', 'Басу'), fix: t('Исправить', 'Түзету'), cut: t('Убрать', 'Алып тастау') }
  const full = claims.every(c => marks[c]), text = (c: Claim) => marks[c] === 'fix' ? read.includes(ruling[c].paper) ? better[c] : `${said[c]} ${t('[исправить на что?]', '[неге түзетеміз?]')}` : said[c]
  function publish() {
    const done = marks as Record<Claim, Mark>, { wrong, unproved } = printed(done, read), ok = !wrong.length && !unproved.length
    const mistakes = wrong.map(c => ({ park: t('убрали верный факт о создании парка', 'парктің құрылуы туралы дұрыс дерек алынып тасталды'), heritage: t('перепутали список Всемирного наследия с биосферными резерватами', 'Дүниежүзілік мұра тізімі биосфералық резерваттармен шатасты'), summer: t('выдали снимок 2019 года за новый', '2019 жылғы сурет жаңа деп берілді'), deeper: t('приписали Чарыну рекорд, которого нет', 'Шарынға жоқ рекорд таңылды') })[c])
    onEnd({
      lesson: wrong.length ? `news-${wrong[0]!}` : unproved.length ? 'news-unproved' : read.includes('blog') ? 'news-blog' : 'news-clean',
      intime: ok, stamp: ok ? undefined : wrong.length ? t('Нужна поправка', 'Түзету керек') : t('Без источника', 'Дереккөзсіз'),
      title: ok ? t('Заметка вышла без ошибок', 'Мақала қатесіз шықты') : wrong.length ? t('Вечером пришлось публиковать поправку', 'Кешке түзету жариялауға тура келді') : t('Угадал, но редактор вернул заметку', 'Дәл таптың, бірақ редактор мақаланы қайтарды'),
      story: ok ? t('Каждое утверждение опирается на документ, и читатель может его открыть.', 'Әр тұжырым құжатқа сүйенеді, оқырман оны аша алады.') : wrong.length ? t(`Читатели заметили: ${mistakes.join('; ')}.`, `Оқырмандар байқап қалды: ${mistakes.join('; ')}.`)
        : t(`Решения верные, но для ${unproved.length} из 4 утверждений ты не открыл документ. Редактор спросил: «Откуда ты это знаешь?»`, `Шешімдер дұрыс, бірақ 4 тұжырымның ${unproved.length}-і бойынша құжат ашылмады. Редактор: «Мұны қайдан білесің?» деп сұрады.`),
      facts: [{ what: t('Прочитано документов', 'Оқылған құжат'), much: String(read.length) }, { what: t('Верных решений', 'Дұрыс шешім'), much: `${4 - wrong.length}/4` }, { what: t('Осталось минут', 'Қалған минут'), much: String(Math.max(0, left)) }],
      trick: read.includes('blog') ? t('Популярный пост отнял две минуты и ничего не доказал: он повторял те же слова без ссылки. Фактчекер ищет не того, кто повторил, а того, кто знает первым: закон, архив, автора снимка.', 'Танымал жазба екі минутыңды алды, бірақ ештеңе дәлелдемеді: сол сөздерді сілтемесіз қайталады. Фактчекер қайталағанды емес, бірінші болып білетінді іздейді: заңды, мұрағатты, сурет авторын.')
        : t('Ты сразу пошёл к первым источникам: закону, карточке ЮНЕСКО, автору снимка. Так быстрее: один такой документ заменяет десять пересказов.', 'Сен бірден алғашқы дереккөздерге жүгіндің: заңға, ЮНЕСКО карточкасына, сурет авторына. Бұл тезірек: осындай бір құжат он қайталауды алмастырады.'),
    })
  }
  const paper = open && docs[open]
  return <div className="sl sn" data-news-shift>
    <Coach kk={lang === 'kk'} goal={goal} tip={coachNews(t, { read, marks, left, cost: NEWS.read })}/>
    <article className="sn-proof" aria-label={t('Черновик заметки', 'Мақаланың нобайы')}>
      <p className="sn-line">{t('Черновик, выходит в 19:00', 'Нобай, 19:00-де шығады')}</p><h2>{t('Чарын удивит каждого', 'Шарын кез келгенді таңғалдырады')}</h2><img src={canyon} alt={t('Красные скалы Чарынского каньона', 'Шарын шатқалының қызыл жартастары')} loading="lazy"/>
      {claims.map((c, i) => <div key={c} className="sn-claim" data-claim={c} data-mark={marks[c]} data-at={at === c || undefined}><p><sup>{i + 1}</sup> <span>{text(c)}</span></p>
        {read.includes(ruling[c].paper) && <p className="sn-found"><b>{docs[ruling[c].paper].name}</b> {docs[ruling[c].paper].text}</p>}
        <div role="group" aria-label={t(`Решение по утверждению ${i + 1}`, `${i + 1}-тұжырым бойынша шешім`)}>{(['keep', 'fix', 'cut'] as const).map(m => <button key={m} type="button" data-set={m} aria-pressed={marks[c] === m} onClick={() => { setAt(c); setMarks({ ...marks, [c]: m }) }}>{act[m]}</button>)}</div></div>)}
      <button type="button" className="sh-main" data-news-publish disabled={!full} onClick={publish}>{full ? t('Отправить в печать', 'Басуға жіберу') : t('Реши по каждому утверждению', 'Әр тұжырым бойынша шеш')}</button>
    </article>
    <div className="sl-desk sn-desk"><h2>{t('Где проверить', 'Қайдан тексеруге болады')}</h2>
      <ul>{papers.map(id => <li key={id}><button type="button" data-paper={id} aria-expanded={open === id} data-read={read.includes(id) || undefined} disabled={!read.includes(id) && left < NEWS.read} onClick={() => { if (!read.includes(id)) { spend(NEWS.read); setRead([...read, id]) } setOpen(open === id ? null : id) }}><span>{docs[id].name}</span> <small>{read.includes(id) ? t('прочитано', 'оқылды') : `${NEWS.read} ${t('мин', 'мин')}`}</small></button>
        {open === id && paper && <blockquote><p>{paper.text}</p>{paper.href ? <a href={paper.href} target="_blank" rel="noreferrer">{paper.from} ↗</a> : <span>{paper.from}</span>}</blockquote>}</li>)}</ul>
      <p className="sl-say" role="status">{left < NEWS.read ? t('Времени на чтение больше нет. Решай по тому, что знаешь.', 'Оқуға уақыт қалмады. Білетініңе сүйеніп шеш.') : ''}</p></div>
  </div>
}
