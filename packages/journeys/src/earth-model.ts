// Spherical mean, not the equatorial radius used by v1-orbit.ts.
// JPL: https://ssd.jpl.nasa.gov/planets/phys_par.html (6371.0084 km)
// https://ssd.jpl.nasa.gov/astro_par.html (J2000 obliquity ≈ 23.44°)
export const EARTH_RADIUS_KM = 6371
const rad = Math.PI / 180

function check(value: number, min: number, max: number) {
  if (!Number.isFinite(value) || value < min || value > max) throw new RangeError('Outside the Earth model')
}

function unit(x: number) {
  return Math.max(-1, Math.min(1, x))
}

/**
 * Subsolar point (degrees, +north/+east). A 365-day circular orbit, with
 * longitude along the orbit measured from the March equinox. Two independent
 * controls: at fixed orbit position we can turn the globe through one mean
 * solar day without changing the declination. Not a civil-time ephemeris.
 */
export function earthSun(day: number, utcHour: number, tiltDeg = 23.44) {
  check(day, 1, 365)
  check(utcHour, 0, 24)
  check(tiltDeg, -90, 90)
  const phase = (day - 80) * (2 * Math.PI / 365)
  const sine = Math.sin(tiltDeg * rad) * Math.sin(phase)
  const lat = Math.abs(sine) < 1e-14 ? 0 : Math.asin(sine) / rad
  return { lat, lon: (12 - utcHour) * 15 }
}

/** Geometric altitude of Sun's centre and hours strictly above a flat horizon.
 * NOAA zenith equation with no refraction, solar radius or equation of time.
 * Solve for the hour angle at which the surface normal is perpendicular to sunlight.
 */
export function earthObservation(lat: number, lon: number, day: number, utcHour: number, tiltDeg = 23.44) {
  check(lat, -90, 90)
  check(lon, -180, 180)
  const sun = earthSun(day, utcHour, tiltDeg)
  const {offset, amplitude, daylightHours, horizonAllDay} = lightBand(lat, sun.lat)
  const sine = offset + amplitude * Math.cos((lon - sun.lon) * rad)
  const elevationDeg = Math.abs(sine) < 1e-14 ? 0 : Math.asin(unit(sine)) / rad
  return { elevationDeg, daylightHours, horizonAllDay }
}

// NOAA geometric noon, with the same zero equation-of-time convention as
// earthSun. Snap to an actual half-hour control (24:00 wraps to 00:00).
export function nearestSolarNoon(longitude: number) {
  check(longitude,-180,180)
  return Math.round((12-longitude/15)*2)%48/2
}

// A vertical metre stick on level ground. Near the horizon the apparent
// position and surrounding terrain matter more: suppress a spurious long
// reading rather than clamping the solar elevation to an invented minimum.
export function metreShadow(elevationDeg: number) {
  check(elevationDeg,-90,90)
  if (elevationDeg <= 0) return 'dark'
  if (elevationDeg < 1) return 'low'
  return elevationDeg === 90 ? 0 : 1 / Math.tan(elevationDeg * rad)
}

// Model hours on the reference meridian, never local clock time. Around
// the date line, one continuous daylight interval crosses the ruler's ends.
export function earthDaylightIntervals(longitude: number, hours: number): [number,number][] {
  check(longitude,-180,180)
  check(hours,0,24)
  if (hours===0) return []
  if (hours===24) return [[0,24]]
  const noon=12-longitude/15
  const start=noon-hours/2, end=noon+hours/2
  if (start<0) return [[0,end],[start+24,24]]
  if (end>24) return [[0,end-24],[start,24]]
  return [[start,end]]
}

// A latitude row in an equirectangular map uses exactly the same horizon
// crossing as the solar clock. Its illuminated arc is centred on sun.lon.
function lightBand(lat: number, declination: number) {
  const offset = Math.sin(lat * rad) * Math.sin(declination * rad)
  const amplitude = Math.cos(lat * rad) * Math.cos(declination * rad)
  // At the pole, longitude is immaterial. At the equinox the centre of the
  // Sun grazes the horizon throughout the day and never rises above it.
  const constant = amplitude < 1e-14
  const horizonAllDay = constant && Math.abs(offset) < 1e-14
  const daylightHours = constant ? (offset > 1e-14 ? 24 : 0) : Math.acos(unit(-offset / amplitude)) * 24 / Math.PI
  return { offset, amplitude, daylightHours, horizonAllDay }
}

export function nightBand(latitude: number, sunLatitude: number, sunLongitude: number) {
  check(latitude, -90, 90)
  check(sunLatitude, -90, 90)
  check(sunLongitude, -180, 180)
  const centre = (sunLongitude + 360) % 360 / 360 // antipode in [0,1)
  const width = 1 - lightBand(latitude,sunLatitude).daylightHours / 24
  return {left: centre - width / 2, width}
}

// U.S. Standard Atmosphere 1976, Part 1, Table 4 & pressure equations.
// Geopotential km at the top of each interval and its signed gradient in K/km.
// Numerical intervals are not the illustrative boundaries of the named layers.
const gradients = [[11, -6.5], [20, 0], [32, 1], [47, 2.8], [51, 0], [71, -2.8], [84.852, -2]] as const

/** Geometric altitude in km above sea level; no extrapolation into the thermosphere. */
export function atmosphereAt(heightKm: number) {
  check(heightKm, 0, 80)
  const h = 6356.766 * heightKm / (6356.766 + heightKm)
  const hydrostatic = 1000 * 9.80665 * 28.9644 / 8314.32 // g₀M₀/R* in K/km
  let base = 0
  let temperature = 288.15
  let pressureHpa = 1013.25
  for (const [top, gradient] of gradients) {
    const dh = Math.min(top, h) - base
    const next = temperature + gradient * dh
    pressureHpa *= gradient === 0
      ? Math.exp(-hydrostatic * dh / temperature)
      : (temperature / next) ** (hydrostatic / gradient)
    temperature = next
    if (h <= top) break
    base = top
  }
  return { temperatureC: temperature - 273.15, pressureHpa }
}

// Depth measured downwards from an illustrative continental surface.
export const earthLayers = [
  {
    id: 'crust', topKm: 0, bottomKm: 30,
    name: { ru: 'Земная кора', kk: 'Жер қыртысы' },
    detail: {
      ru: 'Твёрдые породы под ногами. Чем глубже, тем обычно горячее. Здесь показана кора материка. Под дном океана она бывает толщиной всего около 5 км.',
      kk: 'Аяғымыздың астында қатты тау жыныстары жатыр. Тереңдеген сайын, әдетте, температура көтеріледі. Мұнда материктік қыртыс көрсетілген. Мұхит түбінде оның қалыңдығы небәрі 5 км болуы мүмкін.',
    },
  },
  {
    id: 'mantle', topKm: 30, bottomKm: 2900,
    name: { ru: 'Мантия', kk: 'Мантия' },
    detail: {
      ru: 'Породы с магнием и железом в основном твёрдые даже при температуре выше 1 000 °C. За миллионы лет они медленно меняют форму и текут. Это не океан магмы.',
      kk: 'Құрамында магний мен темір бар тау жыныстары 1 000 °C-тан жоғары температурада да көбіне қатты күйде болады. Миллиондаған жыл ішінде олар пішінін баяу өзгертіп, ағады. Мантия магма мұхиты емес.',
    },
  },
  {
    id: 'outer-core', topKm: 2900, bottomKm: 5150,
    name: { ru: 'Внешнее ядро', kk: 'Сыртқы ядро' },
    detail: {
      ru: 'Поперечные волны проходят через мантию, но не через внешнее ядро. Это указывает на жидкое состояние. Состав сплава на основе железа учёные оценивают и по другим данным.',
      kk: 'Көлденең толқындар мантиядан өтеді, бірақ сыртқы ядродан өтпейді. Бұл заттың сұйық күйде екенін көрсетеді. Темір негізіндегі қорытпаның құрамын бағалау үшін ғалымдар басқа деректерге де сүйенеді.',
    },
  },
  {
    id: 'inner-core', topKm: 5150, bottomKm: EARTH_RADIUS_KM,
    name: { ru: 'Внутреннее ядро', kk: 'Ішкі ядро' },
    detail: {
      ru: 'В центре около 5 400 °C. Почему металл не плавится? Под огромным давлением для плавления железа нужна ещё более высокая температура. Внутреннее ядро твёрдое.',
      kk: 'Жердің ортасында температура шамамен 5 400 °C. Металл неге балқымайды? Орасан зор қысымда темірді балқыту үшін бұдан да жоғары температура қажет. Ішкі ядро қатты күйде.',
    },
  },
] as const

// Approximate heights upwards, following NASA's five-layer overview. There
// is no shell at 10,000 km. Ozone is a concentration profile, not a sixth layer.
export const atmosphereLayers = [
  {
    id: 'troposphere', bottomKm: 0, topKm: 12,
    name: { ru: 'Тропосфера', kk: 'Тропосфера' },
    detail: {
      ru: 'Здесь образуется большинство облаков. В сухом воздухе у земли около 78 % азота и 21 % кислорода. В горах сверху меньше воздуха: давление ниже, а с каждым вдохом мы получаем меньше кислорода.',
      kk: 'Бұлттардың көбі осында түзіледі. Жер бетіне жақын құрғақ ауаның шамамен 78 %-ы азот, 21 %-ы оттек. Тауда төбеміздегі ауа азаяды. Қысым төмендеп, әр тыныста ағзамызға оттек азырақ түседі.',
    },
  },
  {
    id: 'stratosphere', bottomKm: 12, topKm: 50,
    name: { ru: 'Стратосфера', kk: 'Стратосфера' },
    detail: {
      ru: 'На высоте около 15–35 км особенно много озона. Этот газ поглощает часть опасного ультрафиолета. Воздух нагревается, поэтому выше здесь может быть теплее, хотя давление падает.',
      kk: 'Шамамен 15–35 км биіктікте озон көп. Бұл газ зиянды ультракүлгін сәуленің бір бөлігін жұтады. Ауа қызады. Сондықтан қысым төмендесе де, жоғарыда жылырақ болуы мүмкін.',
    },
  },
  {
    id: 'mesosphere', bottomKm: 50, topKm: 80,
    name: { ru: 'Мезосфера', kk: 'Мезосфера' },
    detail: {
      ru: 'Температура снова падает. Воздух здесь очень разрежен, но и его хватает, чтобы многие мелкие космические частицы при быстром полёте раскалялись и оставляли светящийся след.',
      kk: 'Температура қайта төмендейді. Ауа өте сирек. Соған қарамастан, ғарыштан жоғары жылдамдықпен ұшып келген ұсақ бөлшектердің көбі қызады да, жарқыраған із қалдырады.',
    },
  },
  {
    id: 'thermosphere', bottomKm: 80, topKm: 700,
    name: { ru: 'Термосфера', kk: 'Термосфера' },
    detail: {
      ru: 'Редкие частицы газа поглощают энергию солнечного излучения и движутся быстрее. Температура растёт, но частиц мало: они передают мало тепла. Здесь можно увидеть полярное сияние.',
      kk: 'Сирек газ бөлшектері Күн сәулесінің энергиясын сіңіріп, жылдамырақ қозғалады. Температура көтеріледі, бірақ бөлшектер аз болғандықтан, олар аз жылу береді. Мұнда поляр шұғыласы байқалады.',
    },
  },
  {
    id: 'exosphere', bottomKm: 700, topKm: 10000,
    name: { ru: 'Экзосфера', kk: 'Экзосфера' },
    detail: {
      ru: 'Частицы так далеко друг от друга, что почти не сталкиваются. Некоторые улетают в космос. У атмосферы нет резкой внешней границы.',
      kk: 'Бөлшектер бір-бірінен соншалық алыс, тіпті бір-бірімен соқтығыса бермейді. Кейбірі ғарышқа ұшып кетеді. Атмосфераның сыртқы шекарасы анық емес.',
    },
  },
] as const

export const earthLimits = {
  sun: {
    ru: 'Модель: шар, круговая орбита и 365 дней. Час и положение на орбите меняются независимо. Полдень на нулевом меридиане всегда в 12:00. Считаем время, когда центр Солнца выше ровного горизонта, без преломления света. Это не прогноз восхода.',
    kk: 'Модельде Жер шар тәрізді, орбита шеңбер, жыл 365 күн. Уақыт пен орбитадағы орынды бөлек өзгертеміз. Нөлдік меридианда талтүс әрдайым сағат 12:00-де. Күннің ортасы тегіс көкжиектен жоғары тұрған уақытты жарықтың сынуын ескермей есептейміз. Бұл күннің шығу уақытын болжауға арналмаған.',
  },
  interior: {
    ru: 'Глубины округлены. Толщина коры материка в модели 30 км, независимо от масштаба рисунка. Температуры в недрах учёные оценивают косвенно.',
    kk: 'Тереңдік мәндері дөңгелектелген. Сурет масштабы өзгерсе де, модельдегі материктік қыртыстың қалыңдығы 30 км. Жер қойнауындағы температураны ғалымдар жанама деректер арқылы шамалайды.',
  },
  atmosphere: {
    ru: 'Толщина слоёв не в масштабе. Их границы меняются. Для расчёта до 80 км взята стандартная атмосфера США 1976 года, а не сегодняшняя погода.',
    kk: 'Қабаттардың қалыңдығы масштабқа сай емес. Шекаралары өзгеріп тұрады. 80 км-ге дейінгі есеп бүгінгі ауа райына емес, АҚШ-тың 1976 жылғы стандартты атмосфера үлгісіне негізделген.',
  },
} as const

export const earthSources = [
  { label: 'NASA · Earth Facts', url: 'https://science.nasa.gov/earth/facts/' },
  { label: 'NOAA · Solar Position', url: 'https://gml.noaa.gov/grad/solcalc/solareqns.PDF' },
  { label: 'NASA · Meteorology, p. 29', url: 'https://gpm.nasa.gov/education/sites/default/files/lesson_plan_files/Meteorology%20-%20An%20Educators%20Resource.pdf#page=29' },
  { label: 'USGS · P & S waves', url: 'https://www.usgs.gov/media/images/p-wave-and-s-wave-paths-through-earth' },
  { label: 'USGS · Earth’s interior', url: 'https://www.usgs.gov/media/audio/what-do-we-know-about-interior-earth' },
  { label: 'NASA · Layers of the atmosphere', url: 'https://science.nasa.gov/earth/earth-atmosphere/earths-atmosphere-a-multi-layered-cake/' },
  { label: 'EPA · Ozone (15–35 km)', url: 'https://www.epa.gov/ozone-layer-protection/information-ozone-and-ozone-depletion' },
  { label: 'NOAA · Ozone (Q1)', url: 'https://csl.noaa.gov/assessments/ozone/2022/twentyquestions/' },
  { label: 'NASA / NOAA · U.S. Standard Atmosphere 1976', url: 'https://ntrs.nasa.gov/citations/19770009539' },
] as const

// Public, versioned inputs for one repeatable view of the globe. Never store
// rendered pixels, camera gestures, computed values or a device location here.
export const earthModes = ['surface', 'interior', 'atmosphere', 'motion'] as const
export type EarthMode = typeof earthModes[number]
export type EarthState = Readonly<{
  version: 1
  mode: EarthMode
  latitude: number
  longitude: number
  day: number   // orbital position in quarter-day steps, independent of the clock
  hour: number  // half-hours at the reference meridian in the model
  tilt: number
  interior: number
  air: number
  alt: number   // km above sea level (inactive for the exosphere)
}>

// Representative viewpoints, not boundaries or official geographic centres.
export const earthLandmarks = [
  {
    place: [43,50,'Каспийское море','Каспий теңізі'],
    ru: 'Проследи берег Каспия. Он замкнут: несмотря на название, это озеро. Увидишь ли ты такую же границу у Тихого океана?',
    kk: 'Каспийдің жағалауын бойлай қара. Жан-жағын құрлық қоршап жатыр. Атауы теңіз болса да, бұл көл. Тынық мұхитының шекарасы да осындай ма?',
    source:'https://science.nasa.gov/earth/earth-observatory/the-caspians-shallow-north-149054/',
  },
  {
    place: [-19,47,'Остров Мадагаскар','Мадагаскар аралы'],
    ru: 'Обведи остров пальцем. Между ним и Африкой видна полоса воды: это Мозамбикский пролив. А что окружает Каспий?',
    kk: 'Аралды саусағыңмен айналдыра көрсет. Арал мен Африка арасындағы су жолағы — Мозамбик бұғазы. Ал Каспийді не қоршап жатыр?',
    source:'https://science.nasa.gov/earth/earth-observatory/fringing-reef-mayotte-1251/',
  },
  {
    place: [25,13,'Пустыня Сахара','Сахара шөлі'],
    ru: 'Сравни светлую полосу на севере Африки с зелёной у экватора. Где видна пустыня? Можно ли по одному цвету узнать, когда прошёл дождь?',
    kk: 'Африканың солтүстігіндегі ашық түсті жолақты экватор маңындағы жасыл жолақпен салыстыр. Шөл қайда? Түске қарап қана жаңбырдың қашан жауғанын біле аламыз ба?',
    source:'https://science.nasa.gov/earth/earth-observatory/water-beneath-the-sand-152356/',
  },
] as const

export const places = [
  [51.17,71.43,'Астана','Астана'], [-33.92,18.42,'Кейптаун','Кейптаун'],
  [-0.18,-78.47,'Кито','Кито'], [79,16,'Шпицберген','Шпицберген'],
  [0,-154,'Тихий океан','Тынық мұхиты'], [-80,0,'Антарктида','Антарктида'],
  [45,0,'45° с. ш.','45° с. е.'], [-45,0,'45° ю. ш.','45° о. е.'],
  ...earthLandmarks.map(item=>item.place),
] as const

export function initialEarth(mode: EarthMode = 'surface'): EarthState {
  return {version:1, mode, latitude:places[0][0], longitude:places[0][1],
    day:171.25, hour:13, tilt:23.44, interior:0, air:0, alt:5}
}

export function airLayer(alt: number) {
  check(alt, 0, 80)
  return alt >= 80 ? 3 : alt >= 50 ? 2 : alt >= 12 ? 1 : 0
}

// Keep future snapshots opaque; never accept a supplied result instead of
// computing it. Only physically reachable control combinations can be replayed.
const stateFields = Object.keys(initialEarth())
export function isEarthState(value: unknown): value is EarthState {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== stateFields.length ||
      !stateFields.every(key => Object.hasOwn(value, key))) return false
  const s = value as EarthState
  const within = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi
  return s.version === 1 && earthModes.includes(s.mode) &&
    within(s.latitude,-90,90) && within(s.longitude,-180,180) &&
    within(s.day,1,365) && Number.isInteger(s.day * 4) &&
    within(s.hour,0,23.5) && Number.isInteger(s.hour * 2) &&
    (s.tilt === 0 || s.tilt === 23.44) &&
    Number.isInteger(s.interior) && within(s.interior,0,earthLayers.length - 1) &&
    within(s.alt,0,80) && Number.isInteger(s.alt * 2) &&
    (s.air === airLayer(s.alt) || s.air === 4 && s.alt === 80)
}

export function readEarth(state: EarthState) {
  if (!isEarthState(state)) throw new RangeError('Unsupported Earth observation')
  const {latitude,longitude,day,hour,tilt,interior,air,alt,mode} = state
  return {
    sun: earthSun(day,hour,tilt),
    observed: earthObservation(latitude,longitude,day,hour,tilt),
    place: places.find(p => p[0] === latitude && p[1] === longitude),
    layer: mode === 'interior' ? earthLayers[interior] : mode === 'atmosphere' ? atmosphereLayers[air] : undefined,
    airReading: mode === 'atmosphere' && air !== 4 ? atmosphereAt(alt) : undefined,
  }
}

export function earthClock(hour: number) {
  return String(Math.floor(hour)).padStart(2,'0') + (Number.isInteger(hour) ? ':00' : ':30')
}

// kk_review_pending. Keep captions usable as text, including for screen readers.
// Print the same values in the inspector and in the editable Guide seed.
export function earthText(lang: 'ru'|'kk') {
  // WebViews with limited Kazakh ICU data can silently fall back to en-US.
  // Never let a thousands comma be mistaken for a fractional separator.
  const format = (options: Intl.NumberFormatOptions) => {
    const raw = new Intl.NumberFormat(lang === 'ru' ? 'ru-KZ' : 'kk-KZ',{...options,useGrouping:false}).format
    return (n:number) => raw(n).replace('.',',')
  }
  const number = format({maximumFractionDigits:2})
  const pressure = format({maximumSignificantDigits:6})
  const coords = ({latitude, longitude}: EarthState) => {
    const lat = lang === 'ru' ? (latitude < 0 ? 'ю. ш.' : 'с. ш.') : (latitude < 0 ? 'о. е.' : 'с. е.')
    const lon = lang === 'ru' ? (longitude < 0 ? 'з. д.' : 'в. д.') : (longitude < 0 ? 'б. б.' : 'ш. б.')
    return [number(Math.abs(latitude))+'°'+(latitude ? ' '+lat : ''), number(Math.abs(longitude))+'°'+(longitude ? ' '+lon : '')].join(' · ')
  }
  return {number,pressure,coords}
}

export function describeEarth(state: EarthState, lang: 'ru'|'kk'): string {
  const {observed,place,layer,airReading} = readEarth(state)
  const {number,pressure,coords} = earthText(lang)
  const t = (ru:string, kk:string) => lang === 'ru' ? ru : kk
  if (layer) {
    const label = layer.name[lang]
    if (state.mode === 'interior') {
      const range = number(layer.topKm)+'–'+number(layer.bottomKm)+' км'
      return label + t(' · глубина в модели: ',' · модельдегі тереңдік: ') + range + '. ' + layer.detail[lang]
    }
    if (!airReading) return label + t('. Выше 80 км модель не вычисляет давление.','. Модель 80 км-ден жоғарыда қысымды есептемейді.')
    const reading = number(state.alt)+' км: '+pressure(airReading.pressureHpa)+' гПа, '+number(airReading.temperatureC)+' °C.'
    return label+' · '+reading+t(' Стандартная атмосфера, не прогноз.',' Стандартты атмосфера, ауа райы болжамы емес.')
  }
  const point = place && !place[2].includes('°') ? t(place[2],place[3])+' ('+coords(state)+')' : coords(state)
  if (state.mode === 'surface') return point+t('. Карта собрана из разных снимков. По ней не узнать погоду сейчас.',
    '. Карта бірнеше суреттен құрастырылған. Одан қазіргі ауа райын біле алмаймыз.')
  const position = number(state.day)+'/365 · '+earthClock(state.hour)+' · '+t('наклон ','көлбеулік ')+number(state.tilt)+'°'
  const result = observed.horizonAllDay ? t('центр Солнца весь день на горизонте','Күннің ортасы күні бойы көкжиекте') :
    number(observed.daylightHours)+t(' ч света в сутки',' сағ жарық')+' · '+t('высота Солнца ','Күннің биіктігі ')+number(observed.elevationDeg)+'°'
  return point+t('. В модели (','. Модельде (')+position+'): '+result+'.'
}

// View geometry only. These inputs never enter the public observation format.
// Columns of the camera-to-globe matrix: east, north, toward the observer.
export function earthNormal(lat: number, lon: number) {
  const a = lat * rad, b = lon * rad
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)] as const
}
export function earthBasis(lat: number, lon: number) {
  return [...earthNormal(0,lon+90), ...earthNormal(lat+90,lon), ...earthNormal(lat,lon)] as const
}

type Frame = ReturnType<typeof earthBasis>
type Vector = ReturnType<typeof earthNormal>
function project([ex,ey,ez,nx,ny,nz,fx,fy,fz]: Frame, [x,y,z]: Vector): Vector {
  return [x*ex+y*ey+z*ez, x*nx+y*ny+z*nz, x*fx+y*fy+z*fz]
}

// The wedge is defined ONCE in the selected point's frame, not in screen
// coordinates. Both planes go through the same origin as the day map.
export function earthSection(view: Frame, anchor: Frame) {
  const [ex,ey,ez,,,,fx,fy,fz] = anchor
  const slope = .43, norm = Math.hypot(1,slope)
  const a = project(view, [(ex+slope*fx)/norm,(ey+slope*fy)/norm,(ez+slope*fz)/norm])
  const b = project(view, [fx,fy,fz])
  return [a,b] as const
}

// Match the two half-spaces in earth-globe.frag. The front shell can
// occlude both faces; a grazing ray can also miss the remaining solid.
export function earthSectionRadius(faces: ReturnType<typeof earthSection>, x: number, y: number) {
  if (x*x + y*y > 1) return
  const front = Math.sqrt(Math.max(0,1 - x*x - y*y))
  let hit = -Infinity
  for (const [nx,ny,nz] of faces) {
    const offset = nx*x + ny*y
    if (offset + nz*front <= 0) return
    if (nz > 1e-6) hit = Math.max(hit,-offset/nz)
  }
  if (hit >= -front && hit <= front) return Math.hypot(x,y,hit)
}

export function earthRadii(actual: boolean) {
  const fraction = (km: number) => 1 - km/EARTH_RADIUS_KM
  return [actual ? fraction(earthLayers[0].bottomKm) : .96,
    fraction(earthLayers[1].bottomKm), fraction(earthLayers[2].bottomKm)] as const
}

// One graphic interval per named layer. Distances are linear only WITHIN
// an interval. Never extrapolate the 1976 pressure model beyond 80 km.
export function airBandAt(km: number) {
  const index = airLayer(km)
  const {bottomKm,topKm} = atmosphereLayers[index]!
  return index + (km - bottomKm)/(topKm - bottomKm)
}
export function airBandPick(band: number) {
  const index = Math.floor(band)
  const layer = atmosphereLayers[index]
  if (!layer || !Number.isFinite(band)) return
  if (index >= 3) return {air:index,alt:80}
  const value = layer.bottomKm + (band-index)*(layer.topKm-layer.bottomKm)
  // Half-km recording step, without rounding a tap into the next band.
  return {air:index,alt:Math.min(layer.topKm-.5,Math.round(value * 2)/2)}
}
