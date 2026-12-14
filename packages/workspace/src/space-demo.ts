import {addPart,analyze,emptyDesign,type Design} from './space-engineering.ts'
import {recordTick,replayAttempt,startAttempt} from './space-experiments.ts'
import {DT,launch,step} from './space-physics.ts'
import {addJournalEntry,emptySpaceProject,type JournalEntry,type SpaceProject} from './space-project.ts'

type Lang='ru'|'kk'
export const spaceDemoTitle=(lang:Lang)=>lang==='ru'?'Демо · Как заправка меняет высоту?':'Демо · Отын мөлшері биіктікке қалай әсер етеді?'

// This is a short classroom experiment, not a pre-filled flight state.
// Only the source commands and the controlled repeat go into the archive.
// Graphs and playback are obtained from the ordinary experiment reader.
export function createSpaceDemo(lang:Lang):{project:SpaceProject;journal:JournalEntry[]}{
  const ru=lang==='ru'
  const craft=(fill:number):Design=>{
    const base=addPart(addPart(addPart(emptyDesign(),'command'),'tank'),'engine')
    return {parts:base.parts.map(p=>p.kind==='tank'?{...p,fill}:p)}
  }
  const full=craft(1),half=craft(.5)
  const duration=20
  const prediction=ru?'Демо · При той же тяге более лёгкий аппарат быстрее наберёт высоту.':
    'Демо · Тарту күші бірдей болса, жеңіл аппарат биіктікті тезірек жинайды.'
  const source=startAttempt(full,null,prediction)
  const model=analyze(full).vehicle
  const controls={throttle:1,stabilize:true}
  let state=launch(model)
  for(let i=0;i<Math.round(duration/DT);i++){
    state=step(model,state,controls)
    recordTick(source,controls,state)
  }
  const first=replayAttempt(source)
  const second=replayAttempt(source,half)
  const endA=first.samples.at(-1)!.data,endB=second.samples.at(-1)!.data
  const format=new Intl.NumberFormat(lang,{maximumFractionDigits:1})
  const n=(v:number)=>format.format(v)
  const a=n(endA.altitude),b=n(endB.altitude)
  const observation=ru?
    `Демо · Высота через ${duration} с при одинаковых командах: полный бак — ${a} м, половина бака — ${b} м. При меньшей начальной массе подъём быстрее. За этот короткий отрезок нельзя судить обо всём полёте.`:
    `Демо · Бірдей пәрмендермен ${duration} с өткенде толық бакпен ${a} м, жарты бакпен ${b} м биіктікке жетті. Бастапқы массасы аз аппарат тезірек көтерілді. Бұл қысқа уақыт бүкіл ұшуды сипаттамайды.`
  const baseline=ru?
    `Демо · Полный бак. Начальная масса ${n(first.samples[0]!.data.mass)} кг. Через ${duration} с высота ${a} м. Это исходный опыт для сравнения.`:
    `Демо · Бак толы. Бастапқы массасы ${n(first.samples[0]!.data.mass)} кг. ${duration} с өткендегі биіктігі ${a} м. Бұл салыстыруға арналған бастапқы тәжірибе.`
  const question=ru?
    `Демо · Если заполнить бак на 75 %, какой будет высота через ${duration} с? Сделай прогноз и повтори те же команды в «Анализе».`:
    `Демо · Бакты 75 % толтырса, ${duration} с өткенде биіктік қандай болады? Болжам жасап, «Талдау» бөлімінде сол пәрмендерді қайтала.`
  const project:SpaceProject={...emptySpaceProject(),design:craft(.75),
    designs:[{name:ru?'Демо · Полный бак':'Демо · Толық бак',design:full},
      {name:ru?'Демо · Половина бака':'Демо · Жарты бак',design:half}],
    attempts:[{...source,notes:baseline},{...second.attempt,hypothesis:prediction,notes:observation}]}
  const journal=addJournalEntry([],project).map(entry=>({...entry,prediction,observation,question}))
  return {project,journal}
}
