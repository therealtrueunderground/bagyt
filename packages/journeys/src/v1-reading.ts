import type { Language } from './model'

// Public-domain originals only (Civil Code of Kazakhstan, arts. 982–983,
// https://adilet.zan.kz/rus/docs/K990000409_). Do not import comments,
// translations, typography or scans from the online editions. The captions
// below are BAĞYT editorial paraphrases, not quotations or model outputs.
type Bilingual = Record<Language, string>
type Excerpt = {
  author: string
  title: string
  url: string
  edition: Bilingual
  passage: {text: string, detail?: Detail}[]
  labels: Record<Detail, Bilingual>
  captions: Record<'plain' | Detail | 'both', Bilingual>
  puzzle: Bilingual
  evidence: Bilingual
  compare: Bilingual
}
export type Detail = 'context' | 'image'
export type Selection = Record<Detail, boolean>
const pair = (ru: string, kk: string): Bilingual => ({ru, kk})

export const excerpts: Record<Language, Excerpt> = {
  ru: {
    author: 'А. С. Пушкин',
    title: 'Зимнее утро',
    url: 'https://feb-web.ru/feb/pushkin/texts/push10/v03/d03-125.htm?cmd=p',
    edition: pair('ФЭБ · т. 3, 1977, с. 125 · строки 13–15', 'ФЭБ · 3-том, 1977, 125-бет · 13–15-жолдар'),
    passage: [
      {text:'Под голубыми небесами', detail:'context'}, {text:'\n'},
      {text:'Великолепными коврами,', detail:'image'}, {text:'\n'},
      {text:'Блестя на солнце, снег лежит;'}
    ],
    labels: {
      context: pair('Цвет неба', 'Аспанның түсі'),
      image: pair('Образ ковра', 'Кілем бейнесі')
    },
    captions: {
      plain: pair('Снег блестит на солнце.', 'Қар күнге шағылысып жарқырайды.'),
      context: pair('Под голубым небом на солнце сверкает снег.', 'Көк аспан астында қар күнге шағылысып жарқырайды.'),
      image: pair('Снег сияет на солнце, словно нарядный ковёр.', 'Күнге шағылысқан қар әсем кілемдей жарқырайды.'),
      both: pair('Под голубым небом снег сияет на солнце, словно нарядный ковёр.', 'Көк аспан астында күнге шағылысқан қар әсем кілемдей жарқырайды.')
    },
    puzzle: pair('Какого цвета снег в этих строках?', 'Осы жолдарда қардың түсі қандай?'),
    evidence: pair('Поэт называет цвет неба, а про снег говорит, как он блестит. Снег можно представить белым или голубоватым, но его цвет в этих строках не назван. Как бы ты его нарисовал?',
      'Ақын аспанның түсін атайды, ал қардың қалай жарқырағанын айтады. Қарды ақ немесе көгілдір деп елестетуің мүмкін, бірақ бұл жолдарда оның түсі аталмаған. Оны қандай түспен бояр едің?'),
    compare: pair('Найди у Абая другой образ ткани. Как он меняет весенний пейзаж?',
      'Абайдың өлеңінен матаға қатысты басқа бейнені тап. Ол көктем көрінісін қалай өзгертеді?')
  },
  kk: {
    author: 'Абай Құнанбайұлы',
    title: 'Жазғытұры',
    url: 'https://abaiacademy.kz/kz/abaevedenie/abaj-lederini-tsindirmesi/zhazytry',
    edition: pair('Абай академиясы · 11.07.2025 · строки 1–2', 'Абай академиясы · 11.07.2025 · 1–2-жолдар'),
    passage: [
      {text:'Жазғытұры '}, {text:'қалмайды қыстың сызы,', detail:'context'}, {text:'\n'},
      {text:'Масатыдай', detail:'image'}, {text:' құлпырар жердің жүзі.'}
    ],
    labels: {
      context: pair('Конец холодов', 'Ызғардың кетуі'),
      image: pair('Образ бархата', 'Масаты бейнесі')
    },
    captions: {
      plain: pair('Весной земля преображается.', 'Көктемде жер құлпырады.'),
      context: pair('Весной уходит зимний холод, и земля преображается.', 'Көктемде қыстың ызғары кетіп, жер құлпырады.'),
      image: pair('Весной земля переливается, как бархат.', 'Көктемде жер беті масатыдай құлпырады.'),
      both: pair('Весной отступает зимний холод, и земля переливается, как бархат.', 'Көктемде қыстың ызғары кетіп, жер беті масатыдай құлпырады.')
    },
    // Масаты as a soft pile fabric: Қазақстанның ғылымы мен өмірі, 2019, №5, p.166.
    puzzle: pair('Сказано ли, что земля зелёная?', 'Жердің жасыл екені айтылған ба?'),
    evidence: pair('Масаты — мягкая ткань с ворсом, похожая на бархат. Поэт сравнивает с ней землю, но не называет цвет. Что ты представляешь: блеск, мягкость или что-то ещё?',
      'Масаты дегеніміз – барқытқа ұқсас жұмсақ, түкті мата. Ақын жер бетін масатыға теңейді, бірақ түсін атамайды. Сен нені елестеттің: матаның жылтырын ба, жұмсақтығын ба, әлде басқа нәрсені ме?'),
    compare: pair('Посмотри, с чем Пушкин сравнивает снег. Где назван цвет: у снега или у неба?',
      'Пушкин қарды неге ұқсатады? Ақын ненің түсін атайды: қардың ба, аспанның ба?')
  }
}

export function captionFor(source: Language, lang: Language, {context, image}: Selection) {
  const choice = context ? (image ? 'both' : 'context') : (image ? 'image' : 'plain')
  return excerpts[source].captions[choice][lang]
}
