import type {GuideContext, GuideLocale} from './guide-core'
import type {ModuleManifest, ModulePlatform} from './research-workspace-contract'

// This describes *how to use* a tool, never whether it is installed. Availability,
// the actual route and title belong to the host's accepted Studio manifests.
export const researchGuideVersion=2
const revisions={'spatial':1,'motion-lab':2,'astro-research':1,'int-research':1,'knowledge-notebook':1} as const
type ModuleId=keyof typeof revisions
export const isResearchGuide=(id:string):id is ModuleId=>Object.hasOwn(revisions,id)
const tool=(module:ModuleId,material:string,ru:string,kk:string,...aliases:string[])=>({module,material,ru,kk,aliases})
const tools={
 spatial:tool('spatial','conveyor-motion','Инженерная сцена','Инженерлік көрініс','3d сцена','3d көрініс'),
 sensor:tool('spatial','sorter-observation','Датчик','Датчик','сенсор','датчик присутствия','қатысу датчигі'),
 library:tool('spatial','sorter-observation','Компоненты','Компоненттер','библиотека компонентов','компоненттер кітапханасы'),
 program:tool('spatial','logic-condition','Программа','Бағдарлама','редактор программы','бағдарлама редакторы'),
 console:tool('spatial','logic-condition','Диагностика','Диагностика','диагностика сцены','көрініс диагностикасы'),
 experiments:tool('spatial','sorter-observation','Наблюдения','Бақылаулар','журнал измерений','өлшемдер журналы'),
 vector:tool('motion-lab','station-scale','Геометрия движения','Қозғалыс геометриясы','проекция','проекция вектора','вектор проекциясы','вектор'),
 moon:tool('astro-research','moon-phases','Фазы Луны','Ай фазалары','фаза луны','ай фазасы'),
 station:tool('astro-research','station-scale','Станция наблюдений','Бақылау станциясы','оптическая станция','оптикалық станция'),
 mission:tool('astro-research','stellar-background','Спектральная миссия','Спектрлік зерттеу','спектр'),
 photometry:tool('astro-research','stellar-distance','Фотометрия звёзд','Жұлдыз фотометриясы','фотометрия','фотометрию звёзд','фотометрию','жұлдыз фотометриясын'),
 plot:tool('int-research','observation-data','График','График','график функции','функция графигі'),
 circle:tool('int-research','station-scale','Окружность','Шеңбер','тригонометрия'),
 data:tool('int-research','observation-data','Данные и модель','Деректер мен үлгі','вставить csv','импорт csv','csv қою','csv импорты'),
 study:tool('int-research','sample-variation','Вероятность','Ықтималдық','случайная выборка','кездейсоқ таңдама','кездейсоқ іріктеме'),
 algorithms:tool('int-research','logic-condition','Алгоритмы','Алгоритмдер','сортировка','сұрыптау'),
 journal:tool('int-research','observation-data','Журнал экспериментов','Тәжірибелер журналы'),
 'source-trace':tool('knowledge-notebook','source-trace','Свидетельства','Дереккөздер','рабочая тетрадь','жұмыс дәптері'),
 'fair-route':tool('knowledge-notebook','fair-route','Доступный маршрут','Қолжетімді бағыт'),
 'poster-lab':tool('knowledge-notebook','poster-lab','Контраст плаката','Плакат контрасты'),
}
export type GuideTool=keyof typeof tools
type Localized=Record<GuideLocale,string>
export type GuideLink=Localized&{href:string}
type Entry={id:GuideTool;module:ModuleId;revision:number;label:Localized;open:GuideLink;learn:GuideLink}
export type GuideRegistry=ReadonlyMap<GuideTool,Entry>
type Accepted=Pick<ModuleManifest,'id'|'schema'|'version'|'route'|'platforms'|'title'>
export function makeGuideRegistry(client:ModulePlatform,modules:Iterable<{manifest:Accepted}>,
 lesson:(id:string,lang:GuideLocale)=>{title:string}|null,knowledge:(id:string)=>{title:Localized}|undefined):GuideRegistry{
 const registry=new Map<GuideTool,Entry>()
 for(const {manifest:m} of modules){
  if(!isResearchGuide(m.id)||m.schema!==1||m.version!==revisions[m.id]||
     !m.platforms.includes(client)||!/^studio\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(m.route))continue
  for(const id of Object.keys(tools) as GuideTool[]){
   const t=tools[id]
   if(t.module!==m.id||!t.ru||!t.kk||!m.title.ru||!m.title.kk||!/^[-a-z]{1,46}$/.test(t.material))continue
   const atlas=t.module==='knowledge-notebook'
   const title=atlas?knowledge(t.material)?.title:{ru:lesson(t.material,'ru')?.title,kk:lesson(t.material,'kk')?.title}
   // A stale translation or missing lesson must never yield a guessed link.
   if(!title?.ru||!title.kk)continue
   registry.set(id,{id,module:t.module,revision:m.version,label:{ru:t.ru,kk:t.kk},
    open:{href:'#'+m.route,ru:m.title.ru,kk:m.title.kk},
    learn:{href:(atlas?'#knowledge/':'#learn/')+t.material,ru:(atlas?'Атлас: ':'Урок: ')+title.ru,kk:(atlas?'Атлас: ':'Сабақ: ')+title.kk}})
  }
 }
 return registry
}

const normalize=(s:string)=>s.normalize('NFC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function findGuideTool(context:GuideContext,question:string):GuideTool|undefined{
 if(!context.registry||context.assessed||!question||question.length>500)return
 // Match the whole request. “Is there photometry with holograms?” must not
 // become a positive answer about a capability we cannot attest.
 const q=normalize(question)
  .replace(/^(есть ли|доступ(ен|на|но|ны) ли|поддержива(ет|ется) ли|как открыть|где (открыть|найти)) /u,'')
  .replace(/^(в )?ba[ğg]yt( ішінде)? /u,'')
  .replace(/ (бар ма|қолжетімді ме|қалай ашамын|қайдан табамын|в ba[ğg]yt)$/u,'')
 let found:GuideTool|undefined
 for(const id of context.registry.keys()){
  const t=tools[id]
  if([t.ru,t.kk,...t.aliases].some(alias=>normalize(alias)===q)){
   if(found)return
   found=id
  }
 }
 return found
}

export function currentGuideTool(context:GuideContext,diagnose:boolean):GuideTool|undefined{
 const tool=context.research?.tool
 if(!tool||!Object.hasOwn(tools,tool)||tools[tool].module!==context.section||!context.registry?.has(tool))return
 if(context.section==='spatial'){
  if(diagnose&&context.research?.programError&&context.registry.has('program'))return 'program'
  if(context.selectionKind==='sensor'&&(tool==='spatial'||tool==='library')&&context.registry.has('sensor'))return 'sensor'
 }
 return tool
}
