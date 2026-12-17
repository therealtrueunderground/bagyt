import {studioMount} from './studio-module-host'
import type {ComponentType} from 'react'
import {acceptModuleDefinitions,studioModule,type ModuleManifest,type ModuleProperty,type StudioToolProps} from './research-workspace-contract'
import {emptyKnowledgeNotebook,isKnowledgeNotebook,notebookActivities} from './knowledge-notebook'
import {geometryDocumentIssue,isGeometry,newGeometry} from './geometry-domain'
import {isIntelligence,emptyIntelligence} from './intelligence-domain'
import {isAstronomy,emptyAstronomy} from './astronomy-domain'
import {SPATIAL_KEY,emptySpatial,isSpatial} from './spatial-envelope'

import {astronomyProperties,circleProperties,engineeringProperties,geometryProperties,stationProperties,trainingProperties,type StudioScalar} from './studio-properties'

const common={schema:1,version:1,kernel:1,platforms:['desktop','web','mobile'],dependencies:[],
 source:'BAĞYT',license:'LicenseRef-BAGYT-Local',permissions:['local-project','canvas','local-files'],
 formats:[1],verification:'bundled'} as const
const label=(ru:string,kk:string)=>({ru,kk})
const number=(ru:string,kk:string,numeric:StudioScalar):ModuleProperty=>({label:label(ru,kk),kind:'number',numeric})
const choice=(ru:string,kk:string,choices:readonly string[]):ModuleProperty=>({label:label(ru,kk),kind:'choice',choices})
const toggle=(ru:string,kk:string):ModuleProperty=>({label:label(ru,kk),kind:'boolean'})
function info(id:string,workspace:ModuleManifest['workspace'],route:string,documentKey:string,ru:string,kk:string,
 capabilities:ModuleManifest['capabilities'],properties:ModuleManifest['properties']):ModuleManifest{
 return {...common,id,workspace,route,documentKey,title:label(ru,kk),capabilities,properties}
}
const motion=studioModule({...info('motion-lab','engineering','studio/geometry','bagyt-motion-study-v1','Геометрия движения','Қозғалыс геометриясы',
 ['canvas-2d','measurement','comparison','journal'],{
  coordinate:number('Координата точки','Нүкте координатасы',geometryProperties.coordinate),
  calibration:number('Масштаб клетки','Ұяшық масштабы',geometryProperties.calibration),
  axis:choice('Ось проекции','Проекция осі',['x','y']),
 }),version:2,formats:[1,2]},newGeometry,isGeometry,()=>import('./geometry-workspace').then(m=>({default:m.GeometryWorkspace})))
const notebook=studioModule({...info('knowledge-notebook','studio','studio/knowledge/notebook','bagyt-knowledge-notebook-v1','Рабочая тетрадь','Жұмыс дәптері',
 ['journal'],{activity:choice('Страница тетради','Дәптер беті',notebookActivities)}),permissions:['local-project','local-files']},
 emptyKnowledgeNotebook,isKnowledgeNotebook,()=>import('./knowledge-notebook-workspace'))
const intel=studioModule(info('int-research','intelligence','studio/intelligence/data','bagyt-intelligence-study-v1','Математика и данные','Математика және деректер',
 ['canvas-2d','comparison','journal','data'],{
  'circle.angle':number('Угол в окружности','Шеңбердегі бұрыш',circleProperties.angle),
  'circle.radius':number('Радиус окружности','Шеңбер радиусы',circleProperties.radius),
  'training.seed':number('Ключ разбиения','Бөлу кілті',trainingProperties.seed),
  'training.epochs':number('Число эпох','Дәуір саны',trainingProperties.epochs),
  'training.rate':number('Шаг обучения','Үйрету қадамы',trainingProperties.rate),
  'training.task':choice('Тип задачи','Есеп түрі',['regression','classification']),
 }),emptyIntelligence,isIntelligence,()=>import('./intelligence-workspace').then(m=>({default:m.IntelligenceWorkspace})))
const astro=studioModule(info('astro-research','space','studio/space/observations','bagyt-astronomy-study-v1','Астрономическое исследование','Астрономиялық зерттеу',
 ['canvas-2d','scene-3d','measurement','comparison','journal'],{
  'moon.angle':number('Угол Луны в модели','Модельдегі Ай бұрышы',astronomyProperties.angle),
  'moon.latitude':number('Широта Луны в модели','Модельдегі Ай ендігі',astronomyProperties.latitude),
  'station.x':number('Координата X в макете','Макеттегі X координатасы',stationProperties.x),
  'station.y':number('Высота Y в макете','Макеттегі Y биіктігі',stationProperties.y),
  'station.z':number('Координата Z в макете','Макеттегі Z координатасы',stationProperties.z),
  'station.angle':number('Поворот детали','Бөлшектің бұрылуы',stationProperties.angle),
  'station.tilt':number('Наклон детали','Бөлшектің еңкеюі',stationProperties.tilt),
  'station.roll':number('Крен детали','Бөлшектің қисаюы',stationProperties.roll),
  tool:choice('Режим наблюдения','Бақылау режімі',['moon','station','spectrum','photometry']),
 }),emptyAstronomy,isAstronomy,()=>import('./astronomy-workspace').then(m=>({default:m.AstronomyWorkspace})))
const spatial=studioModule(info('spatial','engineering','studio/engineering/scene',SPATIAL_KEY,'Инженерная сцена','Инженерлік көрініс',
 ['scene-3d','physics','virtual-logic','measurement','journal'],{
  position:number('Координаты объекта','Нысан координаталары',engineeringProperties.position),
  rotation:number('Поворот','Бұрылу',engineeringProperties.rotation),
  mass:number('Масса','Масса',engineeringProperties.mass),
  gravity:number('Ускорение тяжести','Еркін түсу үдеуі',engineeringProperties.gravity),
  snap:toggle('Привязка к сетке','Торға байлау'),
 }),emptySpatial,isSpatial,()=>import('./spatial-studio').then(m=>({default:m.SpatialStudio})))

function tool<T>(spec:{manifest:ModuleManifest;draft:()=>T;validate:(value:unknown)=>value is T;load:()=>Promise<{default:ComponentType<StudioToolProps<T>>}>}){
 const Screen=studioMount(spec.manifest,spec.load)
 return {...spec,render:(params:StudioToolProps<unknown>)=>{
  if(!spec.validate(params.initial))return null
  return <Screen {...params} initial={params.initial}/>
 }}
}
export const studioModules={
 spatial:tool(spatial),'int-research':tool(intel),'astro-research':tool(astro),'motion-lab':tool(motion),'knowledge-notebook':tool(notebook),
}
export type StudioKind=keyof typeof studioModules
export type ResearchKind=Exclude<StudioKind,'spatial'>
const definitions=Object.entries(studioModules)
for(const [key,{manifest}] of definitions)if(key!==manifest.id)throw new Error('Studio module key differs from manifest.')
export const registeredModules=acceptModuleDefinitions(definitions.map(([,module])=>module))
export const isStudioKind=(v:unknown):v is StudioKind=>typeof v==='string'&&Object.hasOwn(studioModules,v)
export function studioRoute(route:string,platform:ModuleManifest['platforms'][number]){
 return (Object.keys(studioModules) as StudioKind[]).find(key=>
  studioModules[key].manifest.route===route&&studioModules[key].manifest.platforms.includes(platform))
}

export function studioDocumentIssue(extensions:Record<string,unknown>,language:'ru'|'kk'){
 if(extensions['bagyt-work-kind-v1']!==motion.manifest.id)return null
 const issue=geometryDocumentIssue(extensions[motion.manifest.documentKey])
 if(!issue||issue==='invalid')return null
 const text={
  'missing-dependency':['Не найден локальный модуль калибровки. Скачай неизменённую копию.','Жергілікті калибрлеу құралы табылмады. Өзгермеген көшірмені жүктеп ал.'],
  'incompatible-dependency':['Версия локального модуля калибровки несовместима. Скачай неизменённую копию.','Жергілікті калибрлеу құралының нұсқасы үйлеспейді. Өзгермеген көшірмені жүктеп ал.'],
  'unsupported-version':['Эта версия геометрического проекта пока не поддерживается. Скачай неизменённую копию.','Геометриялық жобаның бұл нұсқасына әлі қолдау жоқ. Өзгермеген көшірмені жүктеп ал.'],
 }[issue]
 return <p role="status" data-studio-document-issue={issue}>{text[language==='ru'?0:1]}</p>
}
