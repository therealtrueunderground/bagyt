// This is a view bookmark, not part of the project. Free text, flight state,
// selections, and instructions from imported files never cross this boundary.
import {EARTH_MU,EARTH_RADIUS} from './space-physics.ts'
import {isTopic,type Depth,type KnowledgeId,type Section} from './space-knowledge-graph.ts'

export type KnowledgeDestination=Section|'journal'
export type KnowledgeBookmark=Readonly<{topic:KnowledgeId; depth:Depth; orbitKm?:number}>
export const demoRange={min:400,max:6400,step:100} as const
const validKm=(km:unknown):km is number=>typeof km==='number'&&km>=demoRange.min&&km<=demoRange.max&&km%demoRange.step===0

export function bookmark(topic:KnowledgeId,depth:Depth,orbitKm?:number):KnowledgeBookmark|null{
  if(!isTopic(topic)||!['basic','study','expert'].includes(depth))return null
  return topic==='orbit'&&validKm(orbitKm)?{topic,depth,orbitKm}:{topic,depth}
}

// Only destinations backed by an actual Studio tab. Analysis requires a
// completed record: if none exists, offer the simulation rather than a dead end.
export function practiceSteps(route:Section,hasAttempts=true,journalAvailable=true,alreadyHere?:Section){
  const first=route==='analysis'&&!hasAttempts?'flight':route
  const steps:KnowledgeDestination[]=[]
  if(first!==alreadyHere)steps.push(first)
  if(journalAvailable)steps.push('journal')
  return steps
}

// Isolated two-body thought experiment, not a prediction for the active craft.
// Circular speed from centripetal acceleration; period from path length / speed.
export function circularExample(altitudeKm:number){
  if(!validKm(altitudeKm))throw new RangeError('Outside orbit diagram range')
  const radius=EARTH_RADIUS+1000*altitudeKm
  const speed=Math.sqrt(EARTH_MU/radius)
  return {earthKm:EARTH_RADIUS/1000,radiusKm:radius/1000,speed,period:2*Math.PI*radius/speed}
}

// Primary evidence: the original Goddard releases with their timed transcripts
// and scene descriptions. The linked official videos stay on the publisher's
// website; no posters, iframe, cookies or media fetch when this helper runs.
const geocenter={
  title:'The Geocenter of the Earth Is Changing (And Why That Matters)',
  producer:'Katie Jepson',
  video:'https://www.youtube.com/watch?v=54AgCRhdwvo&t=91s',
  source:'https://svs.gsfc.nasa.gov/14121/',
  evidence:'https://svs.gsfc.nasa.gov/vis/a010000/a014100/a014121/script_32607_00.html',
  time:'01:31–01:49',
  watch:{
    ru:'От какой точки отсчитывают радиус орбиты? Сравни начало координат на схеме NASA с поверхностью Земли.',
    kk:'Орбита радиусы қай нүктеден өлшенеді? NASA сызбасындағы координаталар басын Жер бетімен салыстыр.',
  },
  offline:{
    ru:'Начало земной системы отсчёта в этом примере — центр масс Земли. Высоту считают от поверхности. В модели Земля круглая, поэтому к высоте нужно прибавить радиус Земли.',
    kk:'Бұл мысалда координаталар басы Жердің масса центрінде. Биіктік Жер бетінен өлшенеді. Модельде Жер шар тәрізді, сондықтан биіктікке Жер радиусын қосу керек.',
  },
}
const lunar={
  title:'Leaders in Lidar | Chapter 3: Take the Next Steps',
  producer:'Ryan Fitzgibbons',
  video:'https://www.youtube.com/watch?v=nIpyy3uDc5Q&t=488s',
  source:'https://svs.gsfc.nasa.gov/14261/',
  evidence:'https://svs.gsfc.nasa.gov/vis/a010000/a014200/a014261/script_33792_01.html',
  time:'08:08–08:23',
  watch:{
    ru:'Понаблюдай за пятью точками на Луне. Что узнаёт орбитальный прибор LOLA, чего не показывает таймер в Мастерской?',
    kk:'Айдағы бес нүктеге назар аудар. Орбитадағы LOLA аспабы Шеберханадағы таймер көрсетпейтін қандай ақпаратты береді?',
  },
  offline:{
    ru:'LOLA посылает свет к лунной поверхности. По времени пути туда и обратно находят расстояние. Серия измерений помогает строить карту рельефа. В Мастерской мы считаем только время работы прибора на поверхности.',
    kk:'LOLA Ай бетіне жарық жібереді. Жарықтың барып қайту уақыты арқылы қашықтықты анықтайды. Бірнеше өлшеу жер бедерінің картасын жасауға көмектеседі. Шеберханада тек Ай бетіндегі аспаптың жұмыс уақытын есептейміз.',
  },
}
export function clipFor(id:KnowledgeId){
  if(id==='orbit'||id==='map')return geocenter
  if(id==='moon'||id==='science')return lunar
  return null
}
