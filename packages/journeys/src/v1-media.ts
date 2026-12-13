import type { Language } from './model'
import { readEarth, type EarthMode, type EarthState } from '@bagyt/journeys/earth-model'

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
  original?: string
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
    status:'frames_checked', section:'motion',
    title:'Changing Solar Insolation',
    author:'NASA/Goddard Space Flight Center Conceptual Image Lab · Walt Feimer (HTSI)',
    source:'https://svs.gsfc.nasa.gov/20063/',
    original:'https://svs.gsfc.nasa.gov/vis/a020000/a020000/a020063/seasons_NTSC.webmhd.webm',
    // Educational use with credit, no endorsement. Original file, no third-party
    // rights marked on SVS #20063. https://www.nasa.gov/nasa-brand-center/images-and-media/
    rights:'NASA Media Usage Guidelines', labels:'en', audio:false, subtitles:[],
    // 900 frames reviewed in order; VP8, 30000/1001 fps, 4:3 display, PTS
    // starts at 0.033. One labelled cycle (Summer → Summer), not a calendar.
    duration:30.063, start:7.5, end:19.5,
    asset:new URL('./media/seasons.webm',import.meta.url),
    sha256:'19362a289d34d2e47f16b85d646103bde76814fd94da6bc08b6e375ca196432c',
    purpose:{
      ru:'Следи за красной осью и освещённым краем Земли справа. Подписи Summer и Winter показывают лето и зиму только на севере. Что в это время на юге?',
      kk:'Қызыл оське және оң жақтағы Жердің жарық бөлігіне қара. Summer (жаз) мен Winter (қыс) солтүстік жарты шарға қатысты. Осы кезде оңтүстікте қай мезгіл?',
    },
    alternative:{
      ru:'В июне северный конец оси наклонён к Солнцу, в декабре от него. Направление оси почти не меняется, но Земля оказывается по другую сторону Солнца. В южном полушарии сезоны меняются наоборот.',
      kk:'Маусымда осьтің солтүстік ұшы Күнге қарай, желтоқсанда Күннен әрі қарай еңкейеді. Осьтің бағыты өзгермейді деуге болады, бірақ Жер Күннің екінші жағына өтеді. Оңтүстік жарты шарда жыл мезгілдері керісінше ауысады.',
    },
  },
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

// The two extracted frames (zero-based 223 and 388) illustrate northern
// seasons, not exact dates. The app calculates daylight, never estimates it
// from a picture. A one-minute margin prevents a rounded "10 h" from deciding.
export const shootMonths = [
  {day:171.25, at:7.5, ru:'Июнь', kk:'Маусым', frame:new URL('./media/seasons-june.jpg',import.meta.url)},
  {day:353.75, at:13, ru:'Декабрь', kk:'Желтоқсан', frame:new URL('./media/seasons-december.jpg',import.meta.url)},
] as const

export function shootWindows(state: EarthState) {
  return shootMonths.map(month=>{
    const {daylightHours,horizonAllDay}=readEarth({...state,mode:'motion',day:month.day}).observed
    const margin=(daylightHours-10)*60
    const result=horizonAllDay ? 'horizon' : Math.abs(margin)<1 ? 'border' : margin>0 ? 'enough' : 'short'
    return {...month,daylightHours,result} as const
  })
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
