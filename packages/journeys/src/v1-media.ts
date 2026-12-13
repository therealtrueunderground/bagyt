import type { Language } from './model'
import type { EarthMode } from './earth-model'

type Pair = Record<Language, string>
type LocalClip = {
  status: 'frames_checked'
  section: EarthMode
  purpose: Pair
  alternative: Pair
  source: string
  title: string
  author: string
  rights: string
  labels: string
  audio: boolean
  subtitles: readonly Language[]
  duration: number
  start: number
  end: number
  asset: URL
  sha256: string
}

// Unreviewed material cannot supply a URL to a player. A YouTube upload is
// not interchangeable with a checked institutional file, even with the same title.
type Candidate = {status:'needs_human_curation'; provider:'youtube'}
const seconds = 272 / 30 // native frames, full file including the final two frames
export const earthMedia: readonly (LocalClip | Candidate)[] = [
  {status:'needs_human_curation', provider:'youtube'},
  {
    status:'frames_checked', section:'interior',
    title:'Shadow Zone', author:'USGS · Steve Dutch, University of Wisconsin–Green Bay',
    source:'https://www.usgs.gov/media/videos/shadow-zone',
    rights:'Public Domain', labels:'en', audio:false, subtitles:[],
    // USGS, Earthquake Hazards Program. Entire silent animation inspected
    // in sequence (frames 0–271); S waves are NOT shown. No endorsement.
    duration:seconds, start:0, end:seconds,
    asset:new URL('./media/shadowzone.mp4', import.meta.url),
    sha256:'4326f7860a439625b1d74e448c41f53e58c72fbcbcffa0264a6a1d1354cc3b45',
    purpose:{
      ru:'Цветные линии показывают пути волн сжатия (P) от одного толчка. Почему на разрезе Земли остаются две тёмные дуги?',
      kk:'Түрлі түсті сызықтар бір дүмпуден тараған бойлық толқындардың (P) жолын көрсетеді. Жер қимасында неліктен екі қара доға қалады?',
    },
    alternative:{
      ru:'На границе жидкого внешнего ядра P-волны меняют направление. Часть проходит через ядро и выходит на дальней стороне. Между ними и волнами, прошедшими только через мантию, остаётся пояс тени. На разрезе он виден с двух сторон.',
      kk:'Сұйық сыртқы ядроның шекарасында P-толқындардың бағыты өзгереді. Бір бөлігі ядро арқылы Жердің арғы бетіне жетеді. Сол толқындар мен тек мантия арқылы өткен толқындардың арасында көлеңке белдеуі қалады. Қимада ол екі жақтан көрінеді.',
    },
  },
]

export function clipFor(mode: EarthMode) {
  return earthMedia.find((item): item is LocalClip => item.status==='frames_checked' &&
    item.section===mode && item.start>=0 && item.start<item.end &&
    item.end<=item.duration && Number.isFinite(item.duration))
}

// Interior of the USGS schematic bands, not travel-time predictions. The far
// example includes waves transmitted through the core (PKP), not a direct P.
export const stations = [
  {angle:90,
    ru:'До этой станции P-волна доходит через мантию, не заходя в ядро.',
    kk:'P-толқын бұл станцияға ядроға кірмей, мантия арқылы жетеді.'},
  {angle:120,
    ru:'Станция в тени: примерно от 104° до 140° прямой P-волны нет. Это не значит, что прибор сломан или других волн нет.',
    kk:'Станция көлеңкеде. Шамамен 104° пен 140° аралығына тікелей P-толқын жетпейді. Бұл аспап істен шықты немесе басқа толқындар жоқ деген сөз емес.'},
  {angle:150,
    ru:'Станция дальше, но сигнал снова есть: волна прошла через ядро и преломилась.',
    kk:'Станция алысырақ болса да, сигнал қайта байқалады. Толқын ядро арқылы өтіп, бағытын өзгертті.'},
] as const
