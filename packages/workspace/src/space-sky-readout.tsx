import {flightEnvironment} from './space-environment'
import {ATMOSPHERE,type Flight,type Telemetry} from './space-physics'
import './space-sky-readout.css'

type Lang='ru'|'kk'
const words={
  ru:{
    title:'Небо и воздух',air:'Атмосфера Земли',vacuum:'Вакуум в модели',moon:'У Луны',
    earthHeight:'Над Землёй',moonHeight:'Над Луной',earthHorizon:'До горизонта Земли',moonHorizon:'До горизонта Луны',
    density:'Плотность по модели',pressure:'Скоростной напор',
    pad:'Сцена «Байконур · Казахстан». Сравни небо над аппаратом и у горизонта. Где оно светлее?',
    landed:'Посадка на Землю не означает возвращения на стартовую площадку. Модель не указывает реальное место посадки.',
    site:'Стартовая площадка и степь вокруг неё созданы по мотивам Байконура. Координаты настоящего космодрома в расчётах не используются.',
    rise:'Чем выше над Землёй, тем меньше плотность воздуха. Он рассеивает меньше солнечного света, поэтому дневное небо темнеет. Горизонт отдаляется.',
    above:'Вокруг аппарата в модели вакуум. Почему у освещённого края Земли видна голубая полоска? Свет рассеивает воздух ниже аппарата.',
    lunar:'В модели вокруг Луны вакуум. Нет ни ветра, ни облаков. При подъёме горизонт отдаляется, а небо даже днём остаётся чёрным.',
    still:'Аппарат неподвижен. Воздух есть, но напор равен нулю. Что изменится при разгоне?',
    moving:'Напор зависит и от скорости, и от плотности воздуха. При той же скорости в разрежённом воздухе напор меньше. Барометр измеряет атмосферное давление.',
    cutoff:'В модели сопротивление воздуха исчезает с высоты {h} над Землёй. В природе такой резкой границы нет.',
    ruler:'Высота отсчитывается от поверхности шара. Расстояние до горизонта считаем по прямой от аппарата, без учёта рельефа.',
    check:'На паузе смени камеру. Вид изменится, а показания останутся прежними.',
    maps:'Карты и масштаб',earth:'Земля',luna:'Луна',artist:'визуализация',science:'научные данные',
    scale:'Карты наложены на сферы. Свет, рельеф вблизи и масштаб аппарата условны. Погода не моделируется. Высоту и момент касания определяет модель, а не снимок.',
    m:'м',km:'км',rho:'кг/м³',pa:'Па',
  },
  kk:{
    title:'Аспан мен ауа',air:'Жер атмосферасы',vacuum:'Модельдегі вакуум',moon:'Ай маңы',
    earthHeight:'Жер бетінен биіктік',moonHeight:'Ай бетінен биіктік',earthHorizon:'Жер көкжиегіне дейін',moonHorizon:'Ай көкжиегіне дейін',
    density:'Модельдегі ауа тығыздығы',pressure:'Динамикалық қысым',
    pad:'«Байқоңыр · Қазақстан» көрінісі. Аппараттың үстінде аспан жарығырақ па, әлде көкжиекте ме?',
    landed:'Жерге қону ұшу алаңына оралуды білдірмейді. Модель нақты қону орнын көрсетпейді.',
    site:'Ұшу алаңы мен оның айналасындағы дала көрінісіне Байқоңыр үлгі болды. Есептеулерде ғарыш айлағының нақты координаттары қолданылмайды.',
    rise:'Жерден көтерілген сайын ауа сиреп, Күн сәулесін азырақ шашыратады. Сондықтан күндіз аспан күңгірттенеді. Көкжиек алыстайды.',
    above:'Модельде аппараттың айналасы вакуум. Неге Жердің жарық жиегінде көгілдір жолақ көрінеді? Аппараттан төмен жатқан ауа жарықты шашыратады.',
    lunar:'Модельде Ай маңы вакуум. Жел де, бұлт та жоқ. Көтерілген сайын көкжиек алыстайды, ал аспан күндіз де қара болып қалады.',
    still:'Аппарат қозғалмай тұр. Ауа бар, бірақ динамикалық қысым нөлге тең. Жылдамдық артқанда не өзгереді?',
    moving:'Динамикалық қысым жылдамдыққа да, ауа тығыздығына да тәуелді. Жылдамдық бірдей болса, ауа сиреген сайын динамикалық қысым төмендейді. Барометр атмосфералық қысымды өлшейді.',
    cutoff:'Модельде Жер бетінен {h} биіктіктен бастап ауа кедергісі жоқ. Табиғатта мұндай айқын шекара болмайды.',
    ruler:'Биіктік шар бетінен есептеледі. Көкжиекке дейінгі қашықтық жер бедерін ескермей, аппараттан түзу сызық бойымен есептеледі.',
    check:'Уақытты кідіртіп, камераны ауыстыр. Көрініс өзгереді, ал аспап көрсеткіштері сол күйінде қалады.',
    maps:'Карталар мен масштаб',earth:'Жер',luna:'Ай',artist:'көрнекі бейне',science:'ғылыми деректер',
    scale:'Карталар шарларға түсірілген. Жарық, жақын жер бедері және аппараттың масштабы шартты. Ауа райы модельденбейді. Биіктік пен жанасу сәті суреттен емес, модель бойынша есептеледі.',
    m:'м',km:'км',rho:'кг/м³',pa:'Па',
  },
} as const

function formats(lang:Lang){
  return {
    distance:new Intl.NumberFormat(lang,{maximumFractionDigits:3}),
    quantity:new Intl.NumberFormat(lang,{maximumSignificantDigits:4}),
    tiny:new Intl.NumberFormat(lang,{notation:'scientific',maximumSignificantDigits:3}),
  }
}
const numbers={ru:formats('ru'),kk:formats('kk')}

// Same geometry and atmospheric model as the drawing; q comes from the
// integrator's telemetry, not the sky colour or an estimate of static pressure.
export function SpaceSkyReadout({lang,frame,readout}:{lang:Lang;frame:Flight;readout:Telemetry}){
  const t=words[lang],fmt=numbers[lang]
  const env=flightEnvironment(frame)
  const moon=frame.body==='moon'
  const onPad=!moon&&frame.status==='pad'
  const zone=moon?'moon':env.density>0?'air':'vacuum'
  const length=(m:number)=>m<10000?fmt.distance.format(m)+' '+t.m:fmt.distance.format(m/1000)+' '+t.km
  const value=(x:number)=>(x>0&&x<.001?fmt.tiny:fmt.quantity).format(x)
  return <details className="space-sky" data-space-sky={zone}>
    <summary>{t.title} · <strong>{t[zone]}</strong></summary>
    <p data-sky-pad={onPad?'':undefined}>{onPad?t.pad:moon?t.lunar:zone==='vacuum'?t.above:t.rise}</p>
    <dl>
      {moon&&<div><dt>{t.moonHeight}</dt><dd data-sky-moon data-value={readout.altitude}>{length(readout.altitude)}</dd></div>}
      <div><dt>{t.earthHeight}</dt><dd data-sky-earth data-value={env.earthAltitude}>{length(env.earthAltitude)}</dd></div>
      <div><dt>{moon?t.moonHorizon:t.earthHorizon}</dt><dd data-sky-horizon data-value={env.horizonDistance}>{length(env.horizonDistance)}</dd></div>
      <div><dt>{t.density}</dt><dd data-sky-density data-value={env.density}>{value(env.density)} {t.rho}</dd></div>
      <div><dt>{t.pressure}</dt><dd data-sky-pressure data-value={readout.pressure}>{value(readout.pressure)} {t.pa}</dd></div>
    </dl>
    {!moon&&frame.status==='landed'&&<p>{t.landed}</p>}
    {zone==='air'&&frame.status!=='landed'&&frame.status!=='crashed'&&<p>{readout.speed===0?t.still:t.moving}</p>}
    {!moon&&<p>{t.cutoff.replace('{h}',length(ATMOSPHERE))}</p>}
    <p>{t.ruler}</p>
    <p>{t.check}</p>
  </details>
}

export function SpaceSkyCredits({lang,platform}:{lang:Lang;platform:'web'|'desktop'|'mobile'}){
  const t=words[lang]
  const source=(label:string,url:string)=>platform==='web'
    ? <a href={url} target="_blank" rel="noopener noreferrer">{label}</a>
    : <span>{label}: <bdi dir="ltr">{url}</bdi></span>
  return <details className="space-sky" data-space-sky-credits="">
    <summary>{t.maps}</summary>
    <p>{t.site}</p>
    <p>{t.scale}</p>
    <p>{t.earth}: {source('Earth Day Map · Solar System Scope / INOVE','https://www.solarsystemscope.com/textures/')}
      {' · '}{source('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/')}</p>
    <p>{t.luna}: {source('CGI Moon Kit (2019) · NASA’s Scientific Visualization Studio · LROC/LOLA','https://svs.gsfc.nasa.gov/4720/')}
      {' · '}{t.artist}: Ernie Wright, {t.science}: Noah Petro.</p>
  </details>
}
