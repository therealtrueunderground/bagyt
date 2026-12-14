import type { Language } from './model'

const pair = (ru:string, kk:string) => ({ru, kk})
export const filmTopics = ['seasons', 'planets', 'crew'] as const
export type FilmTopic = typeof filmTopics[number]
type Caption = Record<Language,string> & {start:number; end:number}
const cue = (start:number, end:number, ru:string, kk:string):Caption => ({start,end,ru,kk})

// Descriptions for the local SVS #20063 excerpt, not an original NASA track.
// ffprobe presentation timestamps at n=269,320,424,520 (zero-based). During
// the dissolves choose the first frame closer to the new label: compare luma
// (absolute differences after crop=186:62:198:312,scale=48:16,format=gray)
// against n=236,278,388,453. Endpoints match clipFor('motion') in v1-media.
export const seasonCaptions = [
  cue(7.5,9.009,'На севере лето, на юге зима.','Солтүстікте жаз, оңтүстікте қыс.'),
  cue(9.009,10.711,'На севере осень, на юге весна.','Солтүстікте күз, оңтүстікте көктем.'),
  cue(10.711,14.181,'На севере зима, на юге лето.','Солтүстікте қыс, оңтүстікте жаз.'),
  cue(14.181,17.384,'На севере весна, на юге осень.','Солтүстікте көктем, оңтүстікте күз.'),
  cue(17.384,19.5,'На севере снова лето.','Солтүстікте қайтадан жаз.'),
]

// YouTube references only: no remote player or thumbnail. On 2026-12-13 checked
// YouTube oEmbed (author, title, ID), playableInEmbed and public storyboard
// samples against the publishers' own timed captions. Not a full playback or
// human editorial approval. Recheck before release. Child-directed embedding
// requires separate designation even with privacy-enhanced mode:
// https://support.google.com/youtube/answer/171780?hl=en
//
// Reproduce the exact intervals below from NASA, NOT a similarly named video:
//   curl -fLsS "$original" | sha256sum
//   JPL: ffmpeg -loglevel error -i "$original" -map 0:2 -t 22 -f srt -
//   Earth Observatory: read cues 16–19 in the SRT at "$original".
// Local notes paraphrase the passage; no YouTube media or music is copied.
export const externalFilms = {
  planets: {
    id:'y6D3qUPEVGA', author:'NASA Jet Propulsion Laboratory',
    title:'Mars in a Minute: How Long is a Year on Mars?',
    source:'https://www.jpl.nasa.gov/videos/mars-in-a-minute-how-long-is-a-year-on-mars/',
    original:'https://d2pn8kiwq2w21t.cloudfront.net/media/videosmsl20170505JPL-20170504-MARSf-0001-720cc.m4v',
    sha256:'6704ba0cdd80390eedac2ced639159cb4700328badda09a1ae7930a4b3c06e7b',
    // M4V, 1800 frames at 30 fps; EIA-608 cues 4–6 and 7–10.
    // YouTube 1 s previews: Earth / 365 at 12 s, Mars / 687 at 19 s.
    captions:[
      cue(5.5,13.567,'Земля делает оборот вокруг Солнца примерно за 365 суток.',
        'Жер Күнді шамамен 365 тәулікте бір айналып шығады.'),
      cue(14.267,21.567,'Марс дальше от Солнца и движется медленнее. Его год длится около 687 земных суток.',
        'Марс Күннен алысырақ әрі баяу қозғалады. Ондағы бір жыл Жердегі шамамен 687 тәулікке тең.'),
    ],
  },
  crew: {
    id:'1TtdOVbWjXo', author:'NASA Earth',
    title:'Picturing Earth: Astronaut Photography In Focus',
    source:'https://science.nasa.gov/earth/earth-observatory/picturing-earth-astronaut-photography-in-focus/',
    original:'https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/videos/transcripts/PicturingEarth_V1.srt',
    sha256:'6ad92530eed90c67e9844fabeec77ee99c48d66b9880c2ac2ffc98d79fc1cd01',
    // NASA links the exact YouTube ID and SRT together. Its 5 s previews
    // show a photographer at 100 s and Earth observations at 105/110/115 s.
    captions:[
      cue(99.938,111,'С борта станции можно заметить природное явление и сделать снимок для учёных.',
        'Станциядан табиғи құбылысты байқап, оны ғалымдар үшін суретке түсіруге болады.'),
      cue(111,117.979,'Космонавтов учат замечать необычные детали и вовремя их снимать.',
        'Ғарышкерлер ерекше белгілерді байқап, дер кезінде суретке түсіруді үйренеді.'),
    ],
  },
} as const

// Separate from YouTube: the M4V linked directly from JPL's page above.
// https://www.jpl.nasa.gov/jpl-image-use-policy/ · educational excerpt; no endorsement.
// Verified the original SHA-256 and reviewed frames [165,647) at 30 fps.
// Just the title, Sun, Earth, Mars, orbits and day counts. No audio, people or logos.
// Reproduce with FFmpeg 9.1, libvpx 1.17.0; input = externalFilms.planets.original:
// ffmpeg -n -threads 1 -filter_threads 1 -i "$input" -map 0:v:0 -an -sn -dn -map_metadata -1 -map_chapters -1 \
//   -vf "trim=start_frame=165:end_frame=647,setpts=PTS-STARTPTS,scale=768:432:flags=lanczos,setsar=1" \
//   -c:v libvpx -threads 1 -deadline good -cpu-used 3 -b:v 540k -crf 15 -g 60 -pix_fmt yuv420p -bitexact earth-mars-year.webm
const [earth, mars] = externalFilms.planets.captions
const elapsed = (time:number) => Math.round((time-earth.start)*1000)/1000
const duration = 16.066 // WebM millisecond time base; last PTS 16.033 + 0.033
export const planetExcerpt = {
  topic:'planets', status:'frames_checked', audio:false,
  asset:new URL('./media/earth-mars-year.webm',import.meta.url),
  sha256:'4072d2a1b81ac9104884fb8d40a82218d92f10253582dfa64b0baaab25d74e8c',
  credit:'Courtesy NASA/JPL-Caltech.',
  start:0, end:duration,
  captions:[
    cue(0,elapsed(earth.end),'Земной год ≈ 365 суток.','Жердегі бір жыл ≈ 365 тәулік.'),
    cue(elapsed(mars.start),duration,'Год на Марсе ≈ 687 земных суток.','Марстағы бір жыл ≈ 687 Жер тәулігі.'),
  ],
  purpose:pair('Сравни числа рядом со словом DAYS. Это земные сутки. У какой планеты год длиннее?',
    'DAYS сөзінің жанындағы сандарды салыстыр. Олар Жер тәулігімен берілген. Қай ғаламшардың жылы ұзақ?'),
} as const

export function filmTime(seconds:number) {
  const ms = Math.round(seconds * 1000)
  return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')
    + (ms%1000 ? ','+String(ms%1000).padStart(3,'0') : '')
}

// A watch link accepts a whole-second start. Lead in rather than dropping
// speech. Unlike an embed it cannot enforce an end: show the stop cue in UI.
export function watchLink(film:typeof externalFilms[keyof typeof externalFilms]) {
  return 'https://www.youtube.com/watch?v='+film.id+'&t='+Math.floor(film.captions[0].start)+'s'
}

export const filmCopy = {
  seasons:{
    title:pair('Смена сезонов','Жыл мезгілдері'),
    question:pair('В Астане лето. А в Кейптауне?', 'Астанада жаз. Ал Кейптаунда ше?'),
    views:[pair('Июнь','Маусым'), pair('Декабрь','Желтоқсан')],
    caption:[
      pair('Summer значит «лето» на севере. Северный конец красной оси наклонён к Солнцу.',
        'Summer солтүстік жарты шардағы жазды білдіреді. Қызыл осьтің солтүстік ұшы Күнге қарай еңкейген.'),
      pair('Winter значит «зима» на севере. Теперь к Солнцу наклонён южный конец оси.',
        'Winter солтүстік жарты шардағы қысты білдіреді. Енді осьтің оңтүстік ұшы Күнге қарай еңкейген.'),
    ],
    reveal:pair('Сравнить полушария','Жарты шарларды салыстыру'),
    answer:pair('В июне в Кейптауне зима. Ось сохраняет почти одно направление, пока Земля обходит Солнце. В июне день длиннее на севере, в декабре на юге. Сравни эти города на глобусе.',
      'Маусымда Кейптаунда қыс болады. Жер Күнді айналғанда осінің бағыты көп өзгермейді. Маусымда күн солтүстікте, желтоқсанда оңтүстікте ұзағырақ. Глобустан екі қаланы салыстыр.'),
  },
  planets:{
    title:pair('Земля и Марс','Жер мен Марс'),
    question:pair('На Марсе день рождения наступит раньше или позже?', 'Марста туған күнің ертерек келе ме, әлде кешірек пе?'),
    views:[pair('Земной год','Жердегі жыл'),pair('Марсианский год','Марстағы жыл')],
    caption:[
      pair('Через 365 земных суток на Марсе пройдёт чуть больше половины года.',
        'Жерде 365 тәулік өткенде, Марста жарты жылдан сәл артық уақыт өтеді.'),
      pair('Через 687 земных суток на Марсе закончится первый год. На Земле почти закончится второй.',
        'Жерде 687 тәулік өткенде, Марста алғашқы жыл аяқталады. Жерде екінші жыл аяқталуға жақын.'),
    ],
    reveal:pair('Сколько ещё ждать?','Тағы қанша күту керек?'),
    answer:pair('После первого земного дня рождения до марсианского останется примерно 322 земных дня: 687 − 365. На схеме показано время, а не размер орбиты. Значения округлены.',
      'Жердегі алғашқы туған күніңнен кейін Марстағы туған күніңе дейін шамамен 322 тәулік қалады: 687 − 365. Сызба орбитаның көлемін емес, уақытты көрсетеді. Сандар дөңгелектелген.'),
  },
  crew:{
    title:pair('Фотограф на МКС','Ғарыштағы фотограф'),
    question:pair('Остров или облако? Как проверить?', 'Арал ма, бұлт па? Қалай тексереміз?'),
    views:[pair('Весь снимок','Толық сурет'),pair('Крупнее','Үлкейту')],
    caption:[
      pair('Найди вытянутый остров справа от Африки. Что на следующем фото может оказаться на другом месте?',
        'Африканың оң жағындағы ұзынша аралды тап. Келесі суретте ненің орны өзгеруі мүмкін?'),
      pair('Это Мадагаскар. Облака могут скрыть его край. Найди ещё один ориентир на берегу Африки.',
        'Бұл Мадагаскар. Бұлттар оның жағалауын жасыруы мүмкін. Африка жағалауынан тағы бір бағдар тап.'),
    ],
    reveal:pair('Как сравнить два снимка?','Екі суретті қалай салыстырамыз?'),
    answer:pair('Попроси второй снимок той же местности с отметкой времени. Совмести береговые линии. За несколько часов облака могут сместиться или изменить форму, а остров останется у того же берега. По одному кадру движение не доказать.',
      'Сол жердің түсіру уақыты көрсетілген екінші суретін сұра. Жағалау сызықтарын беттестір. Бірнеше сағатта бұлттар жылжуы немесе пішінін өзгертуі мүмкін. Арал сол жағалаудың тұсында қалады. Бір ғана сурет қозғалысты дәлелдемейді.'),
  },
} as const
