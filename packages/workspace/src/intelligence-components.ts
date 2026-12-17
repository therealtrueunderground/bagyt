import {createTraining,evaluatePlot,identityMatrix,readMatrix,readPlot,readTrainingParameters,
 type IntelligenceComponentKind,type IntelligenceProject,type MatrixState,type PlotSettings,type TrainingParameters} from './intelligence-domain.ts'
import {newAlgorithm,newCircle,newStudy,readAlgorithm,readCircle,readStudy,
 type AlgorithmSettings,type CircleSettings,type Study} from './intelligence-experiments.ts'
import {isLibraryOrigin,studioComponents,type LibrarySelection} from './studio-components.ts'

export type MathComponent={kind:'function';settings:PlotSettings}|{kind:'matrix';settings:MatrixState}|
 {kind:'circle';settings:CircleSettings}|{kind:'sample';settings:Study}|{kind:'algorithm';settings:AlgorithmSettings}|
 {kind:'training';settings:TrainingParameters}
export const intelligenceLibraryKey='bagyt-intelligence-components'
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
// The existing tool decodes its numeric format. A component may not carry
// silent extras, datasets, private notes, calculated results or scripts.
const sameShape=(raw:unknown,checked:object)=>!!raw&&typeof raw==='object'&&
 Object.keys(raw).length===Object.keys(checked).length&&Object.keys(raw).every(k=>Object.hasOwn(checked,k))
export function isMathComponent(c:unknown):c is MathComponent{
 if(!object(c)||Object.keys(c).length!==2||!Object.hasOwn(c,'settings'))return false
 try{
  switch(c.kind){
   case 'function':{
    const shape=readPlot(c.settings)
    if(!sameShape(c.settings,shape))return false
    const actual=evaluatePlot(shape)
    return actual.error===null&&actual.samples.some(p=>Number.isFinite(p.y))
   }
   case 'matrix':return sameShape(c.settings,readMatrix(c.settings))
   case 'circle':return sameShape(c.settings,readCircle(c.settings))
   case 'sample':return sameShape(c.settings,readStudy(c.settings))
   case 'algorithm':return sameShape(c.settings,readAlgorithm(c.settings))
   case 'training':return sameShape(c.settings,readTrainingParameters(c.settings))
   default:return false
  }
 }catch{return false}
}

export const mathRegistry=studioComponents('math-conditions',isMathComponent,undefined,{
 metadata:entry=>entry.ports.length===0,
 dependency:(part,dep)=>part.kind!==dep.kind,
})

export function selectedMath(project:IntelligenceProject,kind:IntelligenceComponentKind):MathComponent|null{
 const {kind:task,seed,epochs,rate,architecture}=project.data
 const selected=({
  function:{kind:'function',settings:readPlot(project.plot)},
  matrix:{kind:'matrix',settings:project.matrix??identityMatrix()},
  circle:{kind:'circle',settings:project.circle??newCircle()},
  sample:{kind:'sample',settings:project.study??newStudy()},
  algorithm:{kind:'algorithm',settings:project.algorithm??newAlgorithm()},
  training:{kind:'training',settings:{kind:task,seed,epochs,rate,...(architecture?{architecture}:{})}},
 } as const)[kind]
 // Live plot inputs may be in the middle of entering a number/formula.
 return isMathComponent(selected)?selected:null
}
export type MathPlacementIssue='invalid'|'overlap'|'rows'|'labels'|'classes'|'constant'
const trainingIssues:Readonly<Partial<Record<string,MathPlacementIssue>>>={MIN_ROWS:'rows',LABELS:'labels',TRAIN_LABELS:'classes',CONSTANT:'constant'};
export function mathPlacementIssue(project:IntelligenceProject,component:MathComponent):MathPlacementIssue|null{
 if(component.kind!=='training')return null
 try{createTraining({...component.settings,rows:project.data.rows});return null}
 catch(error){
  const code=(error as Error).message
  return trainingIssues[code]??'invalid'
 }
}
export function applyMathComponents(project:IntelligenceProject,parts:readonly LibrarySelection<MathComponent>[]):
 {next:IntelligenceProject;focus:IntelligenceComponentKind;issue?:never}|{issue:MathPlacementIssue;next?:never;focus?:never}{
 if(!parts.length)return {issue:'invalid'}
 const seen=new Set<IntelligenceComponentKind>(),origins={...project.componentOrigins}
 const next={...project,componentOrigins:origins}
 for(const {payload,origin} of parts){
  if(!isMathComponent(payload)||!isLibraryOrigin(origin))return {issue:'invalid'}
  if(seen.has(payload.kind))return {issue:'overlap'}
  const issue=mathPlacementIssue(project,payload)
  if(issue)return {issue}
  const copy=structuredClone(payload)
  if(copy.kind==='function')next.plot=copy.settings
  else if(copy.kind==='matrix')next.matrix=copy.settings
  else if(copy.kind==='circle')next.circle=copy.settings
  else if(copy.kind==='sample')next.study=copy.settings
  else if(copy.kind==='algorithm')next.algorithm=copy.settings
  else next.data={...copy.settings,rows:project.data.rows}
  seen.add(copy.kind);origins[copy.kind]={...origin}
 }
 return {next,focus:parts.at(-1)!.payload.kind}
}

export const stockMath:readonly {id:string;revision:number;title:readonly [string,string];description:readonly [string,string];payload:MathComponent}[]=[
 {id:'parabola',revision:1,title:['Парабола: значение и площадь','Парабола: мәні мен ауданы'],
  description:['Измени коэффициент a и сравни площадь под графиком на [0; 2].','a коэффициентін өзгертіп, [0; 2] аралығындағы график астындағы ауданды салыстыр.'],
  payload:{kind:'function',settings:{formula:'a*x^2+b',a:2,b:1,from:-3,to:4,point:2,integralFrom:0,integralTo:2}}},
 {id:'matrix-shear',revision:1,title:['Сдвиг, сохраняющий площадь','Ауданды сақтайтын ығысу'],
  description:['Сравни вектор до и после преобразования и проверь определитель.','Түрлендіруге дейінгі және кейінгі векторларды салыстырып, анықтауышты тексер.'],
  payload:{kind:'matrix',settings:[1,1,0,1,2,1]}},
 {id:'circle-right-angle',revision:1,title:['Прямой угол и радиус 2','Тік бұрыш және радиус 2'],
  description:['Проверь координаты и не пытайся вычислить тангенс при cos θ = 0.','Координаттарды тексер, cos θ = 0 болса, тангенс анықталмайды.'],
  payload:{kind:'circle',settings:{angle:90,radius:2,unit:'deg'}}},
 {id:'sample-threshold',revision:1,title:['Доля значений не ниже нуля','Нөлден кем емес мәндердің үлесі'],
  description:['Сравни среднее и долю на текущем наборе, не меняя его строки.','Жолдарды өзгертпей, ағымдағы жинақтың орташа мәні мен үлесін салыстыр.'],
  payload:{kind:'sample',settings:{column:'x',kind:'rate',seed:5,size:8,threshold:0,hypothesis:.5}}},
 {id:'algorithm-first-match',revision:1,title:['Первое совпадение после сортировки','Сұрыптаудан кейінгі бірінші сәйкестік'],
  description:['Отследи сравнения при сортировке и найди первое значение −5.','Сұрыптау кезіндегі салыстыруларды бақылап, бірінші −5 мәнін тап.'],
  payload:{kind:'algorithm',settings:{column:'x',key:-5}}},
 {id:'model-regression',revision:1,title:['Короткий опыт: регрессия','Қысқа тәжірибе: регрессия'],
  description:['Сравни потери через 12 эпох. Данные и старые результаты не заменяются.','12 дәуірден кейінгі шығынды салыстыр. Деректер мен бұрынғы нәтижелер өзгермейді.'],
  payload:{kind:'training',settings:{kind:'regression',seed:13,epochs:12,rate:.08}}},
 {id:'model-three-neurons',revision:1,title:['Три нейрона для меток 0/1','0/1 белгілеріне арналған үш нейрон'],
  description:['Проверь на учебных двоичных данных. Копируются настройки, а не набор, веса или оценки.','Оқу екілік деректерінде тексер. Жинақ, салмақтар мен бағалар емес, баптаулар көшіріледі.'],
  payload:{kind:'training',settings:{kind:'classification',architecture:'hidden3',seed:13,epochs:24,rate:.12}}},
]
