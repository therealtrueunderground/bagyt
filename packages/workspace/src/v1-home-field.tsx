import { useState } from 'react';
import { v1Node } from '@bagyt/journeys';
import canyon from '../../../ui/media/charyn.webp';

type Lang = 'ru' | 'kk';
type Depth = 'guided' | 'compare' | 'studio';

// One real source, not a project preview. Points follow the source image's
// aspect ratio. The inquiry stays beside the photograph instead of covering
// the detail being discussed (H5P Image Hotspots 1.11: numbered targets).
const points = [
  { name: 'guide', x: 25, y: 42, link: 'profession:guide' },
  { name: 'light', x: 81, y: 36, link: 'subject:light' },
  { name: 'plan', x: 64, y: 63, link: 'concept:plan' },
] as const;
type Point = typeof points[number]['name'];

const field = {
  ru: {
    place: 'Чарынский каньон', pick: 'Выбери метку на фото',
    photo: 'Слева скалы похожи на башни. Дорога петляет между ними и стеной в тени справа.',
    source: 'Об источнике', credit: 'Фото уменьшено Wikimedia. Номера добавлены в BAĞYT.',
    topics: {
      guide: {
        detail: 'Скалы', title: 'Как описать скалу тому, кто её не видит?',
        guided: 'На что она похожа? Опиши скалу, а близкий человек пусть попробует её найти.',
        compare: '«Рыжая башня» или «скала слева»? Одно сравнение помогает представить форму, другое описание подсказывает, куда смотреть. Попробуй соединить их.',
        studio: 'Составь короткое описание без слова «слева». Дай его другому человеку и проверь, какую из башен он выберет. Что уточнишь для другой аудитории?',
      },
      light: {
        detail: 'Тень', title: 'Почему в каньоне темно даже днём?',
        guided: 'Найди тёмное место справа. Подержи руку между лампой и столом. Что теперь не даёт свету пройти?',
        compare: 'Сравни освещённую скалу слева и тёмный склон справа. Что может перекрывать прямой свет? Проверь догадку с книгой и настольной лампой.',
        studio: 'Часть скал заслоняет прямой свет. Как показать это на сцене? Лампа рядом и далёкое Солнце дают разные пучки лучей. Где перестанет работать аналогия?',
      },
      plan: {
        detail: 'Дорога', title: 'Как уместить целый путь на листе?',
        guided: 'Проведи пальцем вдоль дороги. Нарисуй её на бумаге так, чтобы не пропал поворот.',
        compare: 'Вдали дорога кажется уже. Достаточно ли фото, чтобы узнать её ширину? Нарисуй повороты, а для точного плана подумай, что нужно измерить.',
        studio: 'Набросай схему поворотов. В перспективе один сантиметр на снимке не всегда означает одинаковое расстояние на земле. Как отличить такую схему от плана в масштабе?',
      },
    },
  },
  kk: {
    place: 'Шарын шатқалы', pick: 'Суреттегі белгіні таңда',
    photo: 'Сол жақтағы жартастар мұнараға ұқсайды. Олардың арасымен ирелеңдеп өткен жолдың оң жағында көлеңкелі беткей бар.',
    source: 'Сурет туралы', credit: 'Суретті Wikimedia кішірейтті. Нөмірлер BAĞYT-та қосылды.',
    topics: {
      guide: {
        detail: 'Жартастар', title: 'Жартасты көрмеген адамға оны қалай сипаттайсың?',
        guided: 'Ол неге ұқсайды? Бір жартасты сипаттап бер. Жақын адамың оны тауып көрсін.',
        compare: '«Жирен мұнара» ма, әлде «сол жақтағы жартас» па? Бірі пішінін елестетуге көмектеседі, екіншісі қайда қарау керегін көрсетеді. Екеуін біріктіріп көр.',
        studio: '«Сол жақта» деген сөзсіз қысқаша сипаттама жаз. Оқыған адам қай мұнараны таңдайды? Басқа тыңдаушыға нені нақтылап айтар едің?',
      },
      light: {
        detail: 'Көлеңке', title: 'Шатқалдың кей жері күндіз де неге қараңғы?',
        guided: 'Оң жақтағы көлеңкені тап. Қолыңды шам мен үстелдің арасына тос. Жарықты не бөгеп тұр?',
        compare: 'Сол жақтағы жарық жартас пен оң жақтағы күңгірт беткейді салыстыр. Күн сәулесін не бөгеп тұруы мүмкін? Болжамыңды кітап пен үстел шамын қолданып тексер.',
        studio: 'Жартастар бір жерге тікелей күн сәулесін түсірмей тұр. Мұны сахнада қалай көрсетер едің? Жақындағы шам мен алыстағы Күннің сәулелері қалай ерекшеленеді?',
      },
      plan: {
        detail: 'Жол', title: 'Ұзын жолды бір параққа қалай сыйғызуға болады?',
        guided: 'Жолды саусағыңмен бойлай жүргіз. Бұрылыстарын қалдырмай қағазға салып көр.',
        compare: 'Алыста жол тар болып көрінеді. Оның енін білуге бір сурет жеткілікті ме? Бұрылыстарын сызып, дәл жоспар құру үшін нені өлшеу керегін ойлан.',
        studio: 'Бұрылыстардың сызбасын жаса. Суреттегі бір сантиметр алыстағы және жақындағы әртүрлі қашықтықты білдіреді. Сызба мен масштабты жоспардың айырмасы неде?',
      },
    },
  },
} as const;

export function HomeField({lang, mode, onSelectNode}: {
  lang: Lang; mode: Depth; onSelectNode: (id: string, source?: 'charyn') => void;
}) {
  const [chosen, select] = useState<Point>('guide');
  const [missing, setMissing] = useState(false);
  const t = field[lang];
  const topic = t.topics[chosen];
  const index = points.findIndex(item => item.name === chosen);
  const point = points[index]!;
  const target = v1Node(point.link, lang);

  return <section className="v1-field" aria-label={t.place}>
    <div className="v1-field-body">
      <div className="v1-field-image" role="group" aria-label={t.pick} data-missing={missing || undefined}>
        {missing ? <p>{t.photo}</p> :
          <img src={canyon} width={1280} height={960} fetchPriority="high" alt={t.photo} onError={() => setMissing(true)} />}
        {points.map(({name, x, y}, i) =>
          <button type="button" key={name} data-field-point={name}
            aria-label={(i + 1) + '. ' + t.topics[name].detail} aria-pressed={chosen === name}
            style={missing ? undefined : {left: x + '%', top: y + '%'}}
            aria-controls="v1-field-view" onClick={() => select(name)}>
            <span>{i + 1}</span>{missing && t.topics[name].detail}
          </button>)}
      </div>
      <div className="v1-field-copy" id="v1-field-view">
        <div className="v1-field-kicker">{t.place}</div>
        <div aria-live="polite" aria-atomic="true">
          <div className="v1-field-detail">{index + 1}. {topic.detail}</div>
          <h2>{topic.title}</h2>
          <p>{topic[mode]}</p>
        </div>
        {target && <button type="button" data-field-target={target.id}
          onClick={() => onSelectNode(target.id,target.id==='profession:guide'?'charyn':undefined)}>{target.title}<span aria-hidden="true">→</span></button>}
      </div>
    </div>
    <div className="v1-field-foot">
      <span>{t.pick}</span>
      <details>
        <summary>{t.source}</summary>
        <p>Kazakhstan, Charyn Canyon · kalpaktravel, 2019 · CC BY 2.0. {t.credit}</p>
        <p>commons.wikimedia.org/wiki/File:Kazakhstan,_Charyn_Canyon.jpg<br/>creativecommons.org/licenses/by/2.0/</p>
      </details>
    </div>
  </section>;
}
