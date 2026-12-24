import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChangeEvent, ComponentType, CSSProperties, ReactNode } from 'react';
import { apply, decodeProject, encodeProject, floorIntersection, MAX_ITEMS, planObjects, planRugs, newProject, newToolProject, setProjectExtension } from '@bagyt/project-domain';
import {usePlanAnalysis} from './use-plan-analysis';
import type { PlanObject as Item, PlanProject, Project } from '@bagyt/project-domain';
type Kind = Item['kind'];
import type { IndexedStore, ShelfEntry, Store } from '@bagyt/project-store';
import {readVersions} from './project-history';
import { PlanCanvas } from '@bagyt/scene';
import { Explore, fieldBrief, isKnownArtifact, v1Node, isCharynRecord, type CharynRecord } from '@bagyt/journeys';
import type { EvidenceArtifact } from '@bagyt/journeys';
import {isEarthState,type EarthState} from '@bagyt/journeys/earth-model';
import {earthLaunchQuery,earthLaunchTopic,readEarthLaunch} from '@bagyt/journeys/earth-launch';
import {isEarthEvidenceSnapshot,type EarthEvidenceSnapshot} from '@bagyt/journeys/earth-evidence-state';
import {RouteLab,useRouteLab} from './route-lab';
import {WebSettings,PreferencesDialog,useHelpMode} from './web-settings';
import {Garland,SnowCap,SnowField} from './winter';
import {V1Shell,V1Home} from './v1-shell';
import {LiveHome} from './home-live';
import {CourseCatalog} from './course-catalog';
import {TodayPage} from './today';
import {SchoolPage} from './school';
import {school,useSchool} from './school-client.mjs';
import {attachDesk} from './account-projects';
import spaceCover from './media/home/launch-cover.webp';
import engineeringCover from './media/home/line.webp';
import dataCover from './media/home/stats.webp';
import {isContestSection,type ContestSection} from './contest-shell';
import type {GuideContext} from './guide-core';
import {StudioChrome,type StudioChromeProps} from './studio-chrome';
import {neighbourProject,readOpenProjects,storeOpenProjects,withOpenProject} from './studio-open-projects';
import {getStudyPath,sameTarget,studyFor,studyFromHash,type StudyTarget} from './knowledge-core';
import {KnowledgeHome,KnowledgeReturns,KnowledgeView,StudyContext} from './knowledge-path';
import {knowledgeAddress,knowledgeLinksFor,knowledgeNode,type ActivityId} from './knowledge-network';
import {emptyKnowledgeNotebook,isKnowledgeNotebook} from './knowledge-notebook';
import {FirstSteps} from './v1-approach';
import type {V1Section, HomeProps as MobileHomeProps} from './v1-shell';
import {V1Family,V1FamilyViewer} from './v1-family';
import {V1Path,readPath,writePath,changePathNote,changePathEntry,observePath} from './v1-path';
import type {PathState} from './v1-path';
import {V1Thumb,removeV1Thumbnail,storeV1Thumbnail} from './v1-thumb';
import {PlanGeometry,PlanRoom,PlanConflict,PlanStart,planRejection} from './v1-plan-room';
import {ProjectTitle} from './project-title';
import {PROJECT_FILE_LIMIT,ProjectTransfer} from './project-transfer';
import {V1Projects} from './v1-projects';
import {WorkshopSpecimen} from './workshop-specimen';
import {LEGACY_SLOT} from '@bagyt/project-store';
import {LegacyDrafts,type LegacyResume} from './legacy-drafts';
import {formulaLessonProject} from './learning-formula-project';
import {listLearningExperiments,verifyLearningExperiment,type EvidenceChoice} from './learning-evidence-source';
import {labTracks,type LabTrack,type LabTrackReport} from './learning-lab-tracks.mjs';
import {readCommittedLabReport} from './learning-lab-report';
import {consumeLightLaunch,currentLightLaunch} from './use-light-launch';
import {emptyLight,validateLightArtifact} from './light-model';
import {emptyGuide,fieldGuide,isGuide} from './guide-model';
import {emptyPrint,isPrint} from './print-model';
import type {PrintPlan} from './print-model';
import {isLabReplay,type LabReplay} from '@bagyt/journeys/flagship-lab-model';
import {SPACE_JOURNAL_KEY,SPACE_LAB_KEY,emptySpaceProject,isSpaceJournal,isSpaceProject,
 prepareSpaceProject,readSpaceJournal,type JournalEntry,type SpaceProject} from './space-project';
import {SPATIAL_KEY,emptySpatial,sampleSpatial} from './spatial-envelope';
import {isStudioKind,studioRoute,studioModules,studioDocumentIssue,type StudioKind,type ResearchKind} from './workspace-modules';
import {StudioHubFacts,StudioManifestDiscovery} from './studio-hub-facts';
import '../../../ui/theme.css';
import './workspace.css';
import '../../../ui/qima.css';
import './design-candidate.css';
import './web-shell.css';
import './v1-product.css';
import './design-system.css';
import './studio-hub.css';
import './studio-frame.css';

type Platform = 'web' | 'desktop' | 'mobile';
type Lang = 'ru' | 'kk';
const earthKey='bagyt-earth-view-v1';
const earthEvidenceKey='bagyt-earth-evidence-v1';
const recentStudioKey='bagyt.studio-recent.v1';
function readRecentStudio(){
 try{
  const raw=localStorage.getItem(recentStudioKey);if(!raw||raw.length>1024)return [];
  const value:unknown=JSON.parse(raw);
  return Array.isArray(value)?[...new Set(value.filter((id):id is string=>typeof id==='string'&&
   (id==='workspace'||id===LEGACY_SLOT||/^project:[0-9a-f-]{36}$/.test(id))))].slice(0,8):[];
 }catch{return [];}
}
const creativeKinds = ['light','guide','nature','print'] as const;
type CreativeKind = typeof creativeKinds[number];
type WorkKind = 'workshop' | 'lunar' | CreativeKind | StudioKind;
type View = 'explore' | 'evidence' | 'library' | WorkKind | ContestSection | 'projects' | 'preserved' | 'settings' | 'home' | 'path' | 'family' | 'learn' | 'studio' | 'cover' | 'knowledge' | 'account' | 'together' | 'shift';
type Mode = 'guided' | 'compare' | 'studio';
const ShiftView=lazy(()=>import('./shift').then(m=>({default:m.ShiftView})));
const TogetherScreen=lazy(()=>import('./together').then(m=>({default:m.TogetherScreen})));
const LightStudio=lazy(()=>import('./light-studio').then(m=>({default:m.LightStudio})));
const V1Atlas=lazy(()=>import('@bagyt/journeys/atlas').then(m=>({default:m.V1Atlas})));
const V1Probe=lazy(()=>import('./v1-probes').then(m=>({default:m.V1Probe})));
const GuideStudio=lazy(()=>import('./guide-studio').then(m=>({default:m.GuideStudio})));
const NatureStudio=lazy(()=>import('./nature-studio').then(m=>({default:m.NatureStudio})));
const PrintStudio=lazy(()=>import('./print-studio').then(m=>({default:m.PrintStudio})));
const CoverPlay=lazy(()=>import('./print-studio').then(m=>({default:m.CoverPlay})));
type CoverStop='contrast'|'design'|'path'|'lesson'|'contrast-lesson';
const SpaceStudio=lazy(()=>import('./space-studio').then(m=>({default:m.SpaceStudio})));
const ContestRoute=lazy(()=>import('./contest-route').then(m=>({default:m.ContestRoute})));
const SharedGuide=lazy(()=>import('./guide').then(m=>({default:m.FloatingGuide})));
import type {GuideAiBridge} from './guide-ai-core';
export type {GuideAiBridge} from './guide-ai-core';
const Learning=lazy(()=>import('./learning-panel.jsx').then(m=>({default:m.LearningPanel})));
const studioTools={
 light:[LightStudio,'light-theatre-v1'],guide:[GuideStudio,'audio-guide-v1'],
 nature:[NatureStudio,'nature-atlas-v1'],print:[PrintStudio,'print-workshop-v1']
} as const;
const creative=(id:unknown):id is CreativeKind=>creativeKinds.some(k=>k===id);
const kindKey='bagyt-work-kind-v1';
const fieldKey='bagyt-field-source-v1';
const charynKey='bagyt-charyn-record-v1';
const observatoryKey='bagyt-observatory-v1'; // gitleaks:allow — public project format identifier, not a credential
const v1Tools=['light','guide','plan'] as const;
const workshopTools=[...v1Tools,'lunar'] as const;
type WorkshopTool=typeof workshopTools[number];
type V1Tool=typeof v1Tools[number];
function probeTool(x:unknown):x is 'light'|'guide'{return x==='light'||x==='guide';}
function retainedView(view:WorkKind|'preserved'):View{return probeTool(view)||view==='workshop'||view==='lunar'||view==='print'||isStudioKind(view)?view:'preserved';}
function urlHash(view:View){return view==='explore'?'atlas':view==='library'?'workshop':view==='workshop'?'plan':isStudioKind(view)?studioModules[view].manifest.route:view;}
const atlasTopicForHash=(hash:string)=>hash==='#atlas/earth'?'phenomenon:space-earth':hash==='#atlas/moon'?'interest:space':hash==='#atlas/charyn'?'phenomenon:evidence-charyn':undefined;
const atlasCatalog=/^catalog:(interest|subject|profession|concept|phenomenon|template)$/;
const atlasTopic=(value:unknown,lang:Lang)=>typeof value==='string'&&(atlasCatalog.test(value)||v1Node(value,lang))?value:'';
function webAtlasTopic(address:URL,lang:Lang){
 const values=address.searchParams.getAll('topic');
 return atlasTopic(atlasTopicForHash(address.hash)??(values.length===1?values[0]:undefined),lang);
}
const webAtlasSource=(address:URL)=>address.searchParams.getAll('source').join(',')==='charyn'?'charyn' as const:undefined;
class ToolScreen extends Component<{lang:Lang;children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  const ru=this.props.lang==='ru';
  return <section className="rail-block" role="alert">
   <h1>{ru?'Инструмент недоступен':'Құрал қолжетімсіз'}</h1>
   <p>{ru?'Проверь соединение перед первым запуском. Сохранённый проект не изменён.':'Алғаш ашарда интернет байланысын тексер. Сақталған жоба өзгерген жоқ.'}</p>
   <a href="#library">{ru?'Вернуться к инструментам':'Құралдарға оралу'}</a>
  </section>;
 }
}
function ownWorkView(p:Project|null):WorkKind|'preserved'{
 const ext=p?.extensions;
 if(p?.v===2){
  const tool=ext?.[kindKey];
  if(isStudioKind(tool)){
   const module=studioModules[tool];
   return module.validate(p.extensions[module.manifest.documentKey])?tool:'preserved';
  }
  if(tool==='lunar')return isSpaceProject(p.extensions[SPACE_LAB_KEY])?'lunar':'preserved';
  if(tool==='print')return isPrint(p.extensions[studioTools.print[1]])?'print':'preserved';
  if(!probeTool(tool))return 'preserved';
  const data=p.extensions[studioTools[tool][1]];
  const supported=tool==='guide'?isGuide(data):validateLightArtifact(data);
  return supported?tool:'preserved';
 }
 if(!ext||!Object.hasOwn(ext,kindKey))return 'workshop';
 const kind=ext[kindKey];
 if(kind==='print'&&!isPrint(ext[studioTools.print[1]]))return 'preserved';
 return creative(kind)||kind==='workshop'?kind:'preserved';
}
function requiredWork(view:View):WorkKind|null{
 return view==='evidence'||view==='workshop'?'workshop':creative(view)||view==='lunar'||isStudioKind(view)?view:null;
}
export type GuestShelf = {
 initialSlot:string;
 list():Promise<ShelfEntry[]>;
 create(project:Project):Promise<string>;
 open(slot:string):IndexedStore;
 remember(slot:string):void;
 localTrash?:(entry:ShelfEntry,trashed:boolean)=>Promise<void>;
};
const viewOf=(shelf:GuestShelf|undefined,platform:Platform):View=>{
 const key=window.location.hash.slice(1);
 if(key==='create/cover'||key==='create/cover/swapped')return 'cover';
 if(key==='account'&&platform==='web')return 'account';
 if(key==='together'&&platform==='web')return 'together';
 if(/^shift(\/[a-z]{1,12})?$/.test(key))return 'shift';
 if(key==='learn/reading')return 'reading';
 if(key==='path/question'||key==='path/interest')return 'path';
 if(key==='knowledge'||/^knowledge\/[a-z-]{1,50}$/.test(key))return 'knowledge';
 if(key==='learn'||/^learn\/[a-z][a-z-]{0,45}$/.test(key))return 'learn';
 const tool=studioRoute(key,platform);
 if(tool&&shelf)return tool;
 if(key==='studio/engineering')return 'engineering';
 if(key==='studio/intelligence')return 'intelligence';
 if(key==='studio/space'&&shelf&&platform==='desktop')return 'lunar';
 if(key==='studio'||key==='studio/space'||(!key&&platform==='desktop'))return 'studio';
 if(isContestSection(key)||probeTool(key)||key==='settings'||key==='family'||key==='path'||key==='preserved'||((key==='projects'||key==='lunar'||key==='print')&&shelf))return key;
 if(key==='plan')return 'workshop';
 if(key==='workshop'||key==='library')return 'library';
 return key&&key!=='home'?'explore':'home';
};
const shelfWords={
 ru:{name:'Мои проекты',create:'Новая выставка',opening:'Открываю проект…',empty:'Сохранённых проектов ещё нет.',current:'Текущий',broken:'Не удалось прочитать эту работу. Она не изменена.',failed:'Хранилище недоступно. Попробуй ещё раз.',retry:'Обновить список',blocked:'Заверши сохранение текущей работы или скачай её копию перед переключением.'},
 kk:{name:'Менің жобаларым',create:'Жаңа көрме',opening:'Жоба ашылып жатыр…',empty:'Сақталған жоба әлі жоқ.',current:'Қазіргі жоба',broken:'Бұл жоба ашылмады. Ол өзгертілген жоқ.',failed:'Сақтау орны қолжетімсіз. Қайта көріп көр.',retry:'Тізімді жаңарту',blocked:'Басқа жобаны ашпас бұрын осы жобаны сақта немесе көшірмесін жүктеп ал.'}
} as const;
const discoveryWords={
 ru:{explore:'Исследовать',evidence:'Источники',workshop:'Мой план',lunar:'Лунная лаборатория',spatial:'Инженерная сцена','int-research':'Математика и данные','astro-research':'Астрономическое исследование','motion-lab':'Геометрия движения',light:'Театр света',guide:'Двуязычный аудиогид',nature:'Городской атлас природы',print:'Мастерская тиража',nav:'Разделы BAĞYT',history:'Подпись к экспонату',edit:'Открыть работу с источниками',draft:'Черновик',confirmed:'Оформленная подпись',leave:'В работе есть несохранённые изменения. Выйти, не сохраняя их?'},
 kk:{explore:'Зерттеу',evidence:'Дереккөздер',workshop:'Менің жоспарым',lunar:'Ай зертханасы',spatial:'Инженерлік көрініс','int-research':'Математика және деректер','astro-research':'Астрономиялық зерттеу','motion-lab':'Қозғалыс геометриясы',light:'Жарық театры',guide:'Қос тілді аудиогид',nature:'Қала табиғатының атласы',print:'Таралым шеберханасы',nav:'BAĞYT бөлімдері',history:'Жәдігердің сипаттамасы',edit:'Дереккөздермен жұмысты ашу',draft:'Нобай',confirmed:'Дайын сипаттама',leave:'Жұмыста сақталмаған өзгерістер бар. Сақтамай шығу керек пе?'}
} as const;
const editingModes={
 ru:{steps:['Выбери предмет','Передвинь его','Проверь, шире ли проход'],precision:'Точные координаты',directions:['Влево','Вправо','Вверх','Вниз'],nudge:'Сдвинуть',pairs:'Пар с пересечением',question:'Что изменится, если передвинуть самый правый предмет?'},
 kk:{steps:['Нысанды таңда','Оны жылжыт','Өтетін орын кеңейді ме, тексер'],precision:'Нақты координаттар',directions:['Солға','Оңға','Жоғары','Төмен'],nudge:'Жылжыту',pairs:'Қабаттасқан жұптар',question:'Ең оң жақтағы нысанды жылжытсаң, не өзгереді?'}
} as const;
type SaveState = 'loading' | 'local' | 'changed' | 'saving' | 'saved' | 'error' | 'storeConflict';
type History = { present: Project; before: Project[]; after: Project[] };
const words = {
 ru:{brand:'Мастерская исследований',module:'Пространственный редактор',head:'Спроектируй выставку',sub:'Расставь экспонаты так, чтобы посетителям хватило места пройти.',newTitle:'Моя выставка',project:'Название проекта',plan:'План зала',room:'Внутренний размер',canvas:'План помещения. Для перемещения с клавиатуры выбери объект в списке и используй поля координат.',items:'Объекты',inspect:'Свойства объекта',empty:'Выбери объект на плане или в списке.',add:'Добавить объект',rotate:'Повернуть на 90°',remove:'Убрать',undo:'Отменить',redo:'Повторить',import:'Импорт проекта',export:'Скачать проект',guide:'Как устроен проход',guideBody:'Показан запас между самым правым предметом мебели и стеной. В этом упражнении оставь справа 120 см. Это условие задания, а не строительная норма.',units:'см',loading:'Открываю проект…',local:'Черновик',changed:'Есть несохранённые правки',saving:'Сохраняю…',saved:'Сохранено',error:'Не удалось сохранить. Скачай копию своей работы.',readError:'Старая работа не прочиталась. Новая не заменит её без восстановления хранилища.',draft:'Новая работа',conflict:'Есть пересекающиеся объекты',clear:'Препятствия не пересекаются',aisle:'Запас справа',have:'Полоса справа ≥ 120 см',need:'Полоса справа < 120 см',analyzing:'Проверяю план',noAnalysis:'Расчёт временно недоступен',exported:'Проект скачан',invalid:'Файл не подходит: проверь формат, размер и границы объектов.',replace:'Открыть другой проект?',replaceBody:'Текущая работа будет заменена в этом редакторе. Сначала при необходимости скачай её.',cancel:'Остаться',open:'Заменить проект',titleApply:'Переименовать',blocked:'Это изменение выходит за границы зала или уже достигнут предел.',x:'Слева',y:'Сверху',start:'Планировщик измеряет место на полу. Поворот на 90° меняет ширину и глубину местами, сохраняя верхний левый угол. Плоский ковёр не сужает проход. Предметы на столах не моделируются.',modeDesktop:'Рабочее пространство',modeMobile:'Сенсорный редактор',modeWeb:'Редактор в браузере',table:'Стол',display:'Стенд',bench:'Скамья',plant:'Растение',rug:'Ковёр'},
 kk:{brand:'Зерттеу шеберханасы',module:'Кеңістік редакторы',head:'Көрмені жоспарла',sub:'Келушілер еркін өтуі үшін заттарды орналастыр.',newTitle:'Менің көрмем',project:'Жоба атауы',plan:'Зал жоспары',room:'Ішкі өлшем',canvas:'Бөлме жоспары. Пернетақтамен жылжыту үшін нысанды тізімнен таңдап, координат өрістерін қолдан.',items:'Нысандар',inspect:'Нысан қасиеттері',empty:'Жоспардан не тізімнен бір нысанды таңда.',add:'Нысан қосу',rotate:'90° бұру',remove:'Алып тастау',undo:'Болдырмау',redo:'Қайталау',import:'Жобаны импорттау',export:'Жобаны жүктеп алу',guide:'Өтетін орын қалай есептеледі?',guideBody:'Ең оң жақ нысан мен қабырға арасы көрсетілген. Бұл жұмыста оң жақта 120 см қалдыр. Бұл құрылыс нормасы емес, осы жұмыстың шарты.',units:'см',loading:'Жоба ашылып жатыр…',local:'Нобай',changed:'Сақталмаған өзгерістер бар',saving:'Сақталып жатыр…',saved:'Сақталды',error:'Сақталмады. Жоба көшірмесін жүктеп ал.',readError:'Алдыңғы жоба ашылмады. Сақтау орны қалпына келмейінше жаңа жоба оны алмастырмайды.',draft:'Жаңа жоба',conflict:'Қабаттасқан нысандар бар',clear:'Кедергілер қабаттаспайды',aisle:'Оң жақтағы бос орын',have:'Оң жақтағы жолақ ≥ 120 см',need:'Оң жақтағы жолақ < 120 см',analyzing:'Жоспар тексеріліп жатыр',noAnalysis:'Есеп уақытша қолжетімсіз',exported:'Жоба жүктеп алынды',invalid:'Файл жарамсыз: пішімін, көлемін және нысан шектерін тексер.',replace:'Басқа жобаны ашу керек пе?',replaceBody:'Редактордағы жобаның орнына басқа жоба ашылады. Қажет болса, алдымен осы жобаны жүктеп ал.',cancel:'Қалу',open:'Жобаны ауыстыру',titleApply:'Атауын өзгерту',blocked:'Өзгеріс зал шегінен шығады немесе рұқсат етілген шекке жетті.',x:'Сол жақтан',y:'Жоғарыдан',start:'Жоспар заттың еденде алатын орнын көрсетеді. 90° бұрғанда жоғарғы сол жақ бұрышы орнында қалады, ені мен тереңдігі орын ауыстырады. Жұқа кілем жолды тарылтпайды. Үстел үстіндегі заттар есепке алынбайды.',modeDesktop:'Жұмыс кеңістігі',modeMobile:'Сенсорлы редактор',modeWeb:'Браузер редакторы',table:'Үстел',display:'Көрме тұғыры',bench:'Орындық',plant:'Өсімдік',rug:'Кілем'}
} as const;
const conflictText:Record<Lang,string>={ru:'Другая вкладка или устройство уже сохранили свою версию. Здесь правка не записана; скачай её отдельно.',kk:'Басқа қойынды немесе құрылғы өз нұсқасын сақтады. Мұндағы өзгеріс жазылмады; оны бөлек жүктеп ал.'};
const kinds: Kind[]=['table','display','bench','plant','rug'];
const size: Record<Kind,[number,number]>={table:[140,70],display:[100,35],bench:[125,40],plant:[45,45],rug:[180,110]};
const limit=70;

export {school};
export {accountProjects} from './account-projects';
export type {MobileHomeProps};
export {HomeField} from './v1-home-field';
export {HomeApproach} from './v1-approach';
export {atlasLenses, v1Node} from '@bagyt/journeys';
export type PlanLayoutProps={
 lang:Lang; mode:Mode; outline:ReactNode; children:[ReactNode,ReactNode];
 undo:()=>void; redo:()=>void;
 selection?:{label:string;x:number;y:number;copy?:()=>void;center:()=>void;alignAisle?:()=>void;nudge:(dx:number,dy:number)=>void};
};
export type DesktopDocumentsProps={
 lang:Lang; active?:{slot:string;title:string}; blocked:boolean; failed:boolean;
 trashed:readonly ShelfEntry[];
 open:(slot:string)=>void; projects:()=>void; workshop:()=>void;
};
function StandardPlan({children,undo,redo,selection}:PlanLayoutProps){
 return <div className="studio-grid" onKeyDown={event=>{
   if (event.defaultPrevented||event.nativeEvent.isComposing||event.altKey||!(event.ctrlKey||event.metaKey)||
       (event.target as HTMLElement).closest('input,select,textarea,[contenteditable]')||
       event.currentTarget.querySelector('[data-dragging=true]')) return;
   if(event.code==='KeyZ')event.shiftKey?redo():undo();
   else if(event.code==='KeyY'&&!event.shiftKey)redo();
   else if(event.code==='KeyD'&&!event.shiftKey&&selection?.copy){if(!event.repeat)selection.copy();}
   else return;
   event.preventDefault();
 }}>{children}</div>;
}
export type PlanCommandLabel=(name:'titleApply'|'undo'|'redo'|'import'|'export',label:string)=>ReactNode;
export function Workspace({platform,store:baseStore,shelf,mobileHome:MobileHome,desktopLabel,desktopLayout:DesktopLayout,desktopDocuments:DesktopDocuments,sourceImage,settingsExtra,guideAi}:{platform:Platform;store:Store;shelf?:GuestShelf;mobileHome?:ComponentType<MobileHomeProps>;desktopLabel?:PlanCommandLabel;desktopLayout?:ComponentType<PlanLayoutProps>;desktopDocuments?:ComponentType<DesktopDocumentsProps>;sourceImage?:string;settingsExtra?:(lang:Lang)=>ReactNode;guideAi?:GuideAiBridge}) {
 const lastWebAddress=useRef(window.location.href);
 const [language,setLanguage]=useState<Lang>(()=>{
  const linked=platform==='web'?new URLSearchParams(window.location.search).get('lang'):null;
  if(linked==='kk'||linked==='ru')return linked;
  try{return localStorage.getItem('bagyt-language')==='kk'?'kk':'ru';}catch{return 'ru';}
 });
 function changeLanguage(next:Lang){
  setLanguage(next);
  if(platform!=='web')return;
  const address=new URL(window.location.href);
  if(!address.searchParams.has('lang'))return;
  const routeAlreadyHandled=address.href===lastWebAddress.current;
  address.searchParams.set('lang',next);
  window.history.replaceState(window.history.state,'',address);
  // Updating the language must not acknowledge a still-pending route.
  if(routeAlreadyHandled)lastWebAddress.current=address.href;
 }
 const t=words[language];
 const nav=discoveryWords[language];
 const workTitle=(kind:WorkKind)=>isStudioKind(kind)?studioModules[kind].manifest.title[language]:nav[kind];
 const st=shelfWords[language];
 const preservedLabel=language==='ru'?'Сохранённая работа':'Сақталған жұмыс';
 const guideMode=editingModes[language];
 const [view,setView]=useState<View>(()=>viewOf(shelf,platform));
 const account=useSchool();
 const [activeHash,setActiveHash]=useState(()=>window.location.hash);
 const [returnLesson,setReturnLesson]=useState<string>();
 const [lessonInstrument,setLessonInstrument]=useState<{lesson:string;tool:'photometry'}>();
 const [formulaVisit,setFormulaVisit]=useState<{lesson:string;point:string;documentId:string;tool:'photometry'|'study';returning:boolean}>();
 const [studyTrail,setStudyTrail]=useState<string>();
 const [notebookFocus,setNotebookFocus]=useState<{project:string;activity:ActivityId}>();
 const [practiceEvidence,setPracticeEvidence]=useState<{target:string;result:string}>();
 const recordEarthPractice=useCallback(()=>setPracticeEvidence(previous=>previous??{target:'atlas:earth',result:'cut-and-rotated'}),[]);
 const [dockWidth,setDockWidth]=useState(0);
 const [preferencesOpen,setPreferencesOpen]=useState(false);
 const [coverTrail,setCoverTrail]=useState(false);
 const [printLessonSlot,setPrintLessonSlot]=useState<string>();
 const [sceneLessonSlot,setSceneLessonSlot]=useState<boolean>(false);
 const [context,setContext]=useState<{route:View;detail:Partial<GuideContext>}>();
 const onGuideContext=useCallback((detail:Partial<GuideContext>)=>setContext({route:view,detail}),[view]);
 const goHash=(hash:string)=>{if(window.location.hash!==hash)window.location.hash=hash;};
 // History owns only the current route. A link may select a public topic,
 // never a project: a replay must match the actual active guest slot.
 const [arrival]=useState(()=>{
  const marker=view==='explore'?window.history.state?.bagytAtlasV1:undefined;
  const address=new URL(window.location.href),linked=atlasTopicForHash(address.hash);
  const topic=platform==='web'?webAtlasTopic(address,language):atlasTopic(linked??marker?.topic,language);
  const matching=!!topic&&marker?.topic===topic;
  const replay=matching&&shelf&&marker.slot===shelf.initialSlot?shelf.initialSlot:undefined;
  const nav=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
  return {topic,replay,fresh:platform==='web'&&view==='explore'&&!!topic&&!matching&&linked!=='phenomenon:evidence-charyn'&&nav?.type==='navigate'};
 });
 const [atlasNode,setAtlasNode]=useState(arrival.topic);
 const [freshEntry,setFreshEntry]=useState(arrival.fresh);
 const [earthLaunch,setEarthLaunch]=useState(()=>platform==='web'&&view==='explore' ?
  readEarthLaunch(new URL(window.location.href)) : undefined);
 const [lightDepth,setLightDepth]=useState(()=>platform==='web'?currentLightLaunch(new URL(window.location.href),window.history.state):undefined);
 const lastWebLight=useRef(lightDepth);
 useEffect(()=>{
  // The browser may already have followed a different hash before React
  // installs its listeners. Normalize only the address actually rendered.
  if(platform!=='web'||window.location.href!==lastWebAddress.current)return;
  const initial=new URL(lastWebAddress.current);
  lastWebLight.current=consumeLightLaunch(initial,window.history);
  lastWebAddress.current=initial.href;
 },[platform]);
 const [pathState,setPathState]=useState<PathState|null>(readPath);
 // Refresh other windows' accepted notes and pins only on entry, never during typing.
 useEffect(()=>{if(view==='path')setPathState(readPath());},[view]);
 useEffect(()=>observePath(()=>setPathState(readPath())),[]);
 const [atlasSource,setAtlasSource]=useState<'charyn'|undefined>(()=>webAtlasSource(new URL(window.location.href)));
 const [store,setStore]=useState(baseStore);
 const [activeSlot,setActiveSlot]=useState(shelf?.initialSlot);
 const [recentStudioSlots,setRecentStudioSlots]=useState<string[]>(readRecentStudio);
 const [openStudioSlots,setOpenStudioSlots]=useState<readonly string[]>(readOpenProjects);
 // The last tab closes only after the page has really left for the hub: the person may still choose to stay.
 const closingStudio=useRef<string|undefined>(undefined);
 const [replaySlot,setReplaySlot]=useState(arrival.replay);
 useEffect(()=>{
  if(view!=='explore'){setFreshEntry(false);return;}
  try{
   const bagytAtlasV1={topic:atlasNode,slot:replaySlot===activeSlot?activeSlot:undefined};
   window.history.replaceState({...window.history.state,bagytAtlasV1},'');
  }catch{ /* Losing a navigation hint must never prevent project access. */ }
 },[view,atlasNode,activeSlot,replaySlot]);
 const [rows,setEntries]=useState<ShelfEntry[]|null>(null);
 const entries=rows?.filter(row=>!row.trashed)??null;
 const trashed=rows?.filter(row=>row.trashed)??[];
 const pathJump=activeHash==='#path/question'?'question':activeHash==='#path/interest'?'interest':undefined;
 const visiblePath=pathState&&trashed.length?{...pathState,pins:pathState.pins.filter(slot=>!trashed.some(row=>row.slot===slot))}:pathState;
 const [shelfFailed,setShelfFailed]=useState(false);
 const [shelfBusy,setShelfBusy]=useState(false);
 const [shelfRefresh,setShelfRefresh]=useState(0);
 const [mode,setMode,modeStored]=useHelpMode();
 const [evidenceDirty,setEvidenceDirty]=useState(false);
 const [compact,setCompact]=useState(()=>matchMedia('(max-width: 670px)').matches);
 const [showTools,setShowTools]=useState(false);
 const toolsVisible=!compact||showTools;
 const [history,setHistory]=useState<History|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const [saveState,setSaveState]=useState<SaveState>('loading');
 const [readFailed,setReadFailed]=useState(false);
 const [message,setMessage]=useState<string>('');
 const [pending,setPending]=useState<Project|null>(null);
 const [pasteImport,setPasteImport]=useState(false);
 const [demoLoading,setDemoLoading]=useState(false);
 const demoPending=useRef(false);
 const demoEpoch=useRef(0);
 const openDemo=useRef<((value:SpaceProject,journal:JournalEntry[],title:string)=>void)|null>(null);
 const [transfer,setTransfer]=useState<{document:string|null}|null>(null);
 const [titleDirty,setTitleDirty]=useState(false);
 const historyRef=useRef<History|null>(null);
 const serial=useRef<Promise<void>>(Promise.resolve());
 const lastWrite=useRef(0);
 const fileRead=useRef(0);
 const shelfOp=useRef(false);
 const modal=useRef<HTMLDialogElement>(null);
 const attach=useRef<HTMLInputElement>(null);
 const importButton=useRef<HTMLButtonElement>(null);
 const main=useRef<HTMLElement>(null);
 const priorView=useRef(view);
 const mounted=useRef(false);
 const p=history?.present??null;
 const artifact=p?.extensions?.['exhibit-evidence-v1'];
 const plan=p?.v===1&&ownWorkView(p)==='workshop'?p:null;
 const stats=usePlanAnalysis(view==='workshop'?plan:null);
 const [routeOpen,setRouteOpen]=useState(false);
 const route=useRouteLab(plan,view==='workshop'&&routeOpen);
 useEffect(()=>{if(view!=='workshop')setRouteOpen(false);},[view]);
 const rugs=plan?planRugs(plan):[];
 const objects=plan?(rugs?.length?[...plan.items,...rugs]:plan.items):[];
 const item=objects.find(v=>v.id===selected);

 function blankProject(kind:WorkKind='workshop',context?:'charyn'):Project{
  if(isStudioKind(kind)){
   const module=studioModules[kind];
   return newToolProject(module.manifest.title[language],{[kindKey]:kind,[module.manifest.documentKey]:module.draft()});
  }
  if(kind==='lunar')return newToolProject(nav.lunar,{[kindKey]:kind,[SPACE_LAB_KEY]:emptySpaceProject()});
  if(kind!=='workshop'){
   const blocks:Record<string,unknown>={[kindKey]:kind};
   if(probeTool(kind))blocks[studioTools[kind][1]]=kind==='light'?emptyLight():emptyGuide();
   if(kind==='print')blocks[studioTools.print[1]]=emptyPrint();
   const draft=newToolProject(nav[kind],blocks);
   return context==='charyn'&&fieldBrief(language,kind)?setProjectExtension(draft,fieldKey,context):draft;
  }
  return {...newProject(language==='ru'?'План пространства':'Кеңістік жоспары'),items:[]};
 }
 useEffect(()=>{
  let open=true;
  mounted.current=true;
  setReadFailed(false);
  const startProject=(next:Project, status:SaveState)=>{
   if(!open)return;
   const h={present:next,before:[],after:[]};
   historyRef.current=h;setHistory(h);setTitleDirty(false);setSaveState(status);
  };
  void store.load().then(v=>{
   // A first Web visit can go straight to the requested tool. The draft has
   // no stored revision; the first explicit edit uses the regular CAS path.
   const kind=requiredWork(viewOf(shelf,platform));
   startProject(v??blankProject(kind??'workshop'),v?'saved':'local');
  },(error:unknown)=>{
   if(open&&shelf?.localTrash&&error instanceof DOMException&&error.name==='NotFoundError'){
    // Never turn the removed slot or a randomly generated, uncommitted slot
    // into an editor. A draft would become unreachable after reloading.
    detach();
    return;
   }
   if(open){setReadFailed(true);startProject(blankProject(),'error');}
  });
  return ()=>{open=false;mounted.current=false;};
 // Initial language applies only to a new project, not to a user's existing title.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[store]);

 useEffect(()=>{
  document.documentElement.lang=language;
  document.title='BAĞYT'+(probeTool(view)||view==='lunar'||isStudioKind(view)?' · '+workTitle(view):view==='workshop'?' · '+(language==='ru'?'План пространства':'Кеңістік жоспары'):'');
  try {localStorage.setItem('bagyt-language',language);} catch {}
 },[language,t.module,view,nav,st.name,preservedLabel]);
 useEffect(()=>{if(priorView.current!==view){priorView.current=view;window.scrollTo(0,0);main.current?.focus({preventScroll:true});}},[view]);

 useEffect(()=>{
  if(platform!=='web')return;
  let task=0;
  const returnFocus=()=>{
   cancelAnimationFrame(task);
   task=requestAnimationFrame(()=>{
    // A more specific destination (a model control, or a saved entry)
    // can already have focus; only repair the otherwise empty body focus.
    const hasLight=currentLightLaunch(new URL(window.location.href),window.history.state)!==undefined;
    if(!hasLight&&document.activeElement===document.body)main.current?.focus({preventScroll:true});
   });
  };
  const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
  const show=(event:PageTransitionEvent)=>{if(event.persisted)returnFocus();};
  if(navigation?.type==='back_forward')returnFocus();
  window.addEventListener('pageshow',show);
  return ()=>{cancelAnimationFrame(task);window.removeEventListener('pageshow',show);};
 },[platform]);

 useEffect(()=>{
  const query=matchMedia('(max-width: 670px)');
  const change=(event:MediaQueryListEvent)=>setCompact(event.matches);
  query.addEventListener('change',change);
  return ()=>query.removeEventListener('change',change);
 },[]);
 useEffect(()=>{
  function changed(event?:HashChangeEvent|PopStateEvent){
   const address=new URL(window.location.href),hash=address.hash;
   const incomingLight=platform==='web'?currentLightLaunch(address,window.history.state):undefined;
   // History traversal can change the query AND hash without hashchange.
   // When both events do fire, handle the destination only once.
   if(platform==='web'&&address.href===lastWebAddress.current&&incomingLight===lastWebLight.current)return;
   const next=viewOf(shelf,platform);
   const leaves=next!==view||((view==='learn'||view==='knowledge')&&hash!==activeHash);
   const previous=platform==='web'?lastWebAddress.current:(event as HashChangeEvent|undefined)?.oldURL;
   const restore=()=>window.history.replaceState(window.history.state,'',previous||activeHash||window.location.pathname+window.location.search);
   if(shelfBusy&&leaves||leaves&&(evidenceDirty||titleDirty)&&!window.confirm(nav.leave)){closingStudio.current=undefined;restore();return;}
   if(platform==='web'){
    lastWebLight.current=consumeLightLaunch(address,window.history);
    lastWebAddress.current=address.href;setLightDepth(lastWebLight.current);
   }
   if(next==='knowledge'&&hash!==activeHash){window.scrollTo(0,0);main.current?.focus({preventScroll:true});}
   if(next==='home'){setReturnLesson(undefined);setPracticeEvidence(undefined);setStudyTrail(undefined);setFormulaVisit(undefined);}
   else if(next!=='learn')setFormulaVisit(value=>value?.returning?{...value,returning:false}:value);
   if(next!=='cover'&&next!=='explore'&&next!=='path'&&next!=='learn')setCoverTrail(false);
   setActiveHash(hash);
   if(platform==='web'){
    const langs=address.searchParams.getAll('lang'),routeLang=langs.length===1?langs[0]:undefined;
    if(routeLang==='ru'||routeLang==='kk')setLanguage(routeLang);
    if(next==='explore'){
     const topic=webAtlasTopic(address,language),marker=window.history.state?.bagytAtlasV1;
     setAtlasNode(topic);setAtlasSource(webAtlasSource(address));setEarthLaunch(readEarthLaunch(address));
     // A URL can never name a local project. Only revisit a replay tied to
     // the very same work, while that work is still the active selection.
     setReplaySlot(topic&&marker?.topic===topic&&marker?.slot===activeSlot?activeSlot:undefined);
     setFreshEntry(false);
    }
   }else if(next==='explore'&&hash.startsWith('#atlas/')){
    setAtlasNode(atlasTopicForHash(hash)??'');
    setReplaySlot(undefined);setFreshEntry(false);
   }
   if(next!==view){
    const kind=requiredWork(next), h=historyRef.current;
    if(kind&&h&&saveState==='local'&&!readFailed&&!evidenceDirty&&!pending&&
       h.before.length===0&&h.after.length===0&&!titleDirty&&ownWorkView(h.present)!==kind){
     // Switching away from a pristine draft is not a project creation or write.
     const first=blankProject(kind), updated={present:first,before:[],after:[]};
     historyRef.current=updated;setHistory(updated);setSelected(null);setMessage('');
    }
    setEvidenceDirty(false);setTitleDirty(false);setView(next);
   }
  }
  window.addEventListener('hashchange',changed);
  if(platform==='web'){
   window.addEventListener('popstate',changed);
   // Reconcile a navigation that took place before subscription (for
   // example, immediately after a service-worker-served reload).
   changed();
  }
  return ()=>{window.removeEventListener('hashchange',changed);window.removeEventListener('popstate',changed);};
 },[view,activeHash,activeSlot,evidenceDirty,nav.leave,shelf,shelfBusy,platform,saveState,readFailed,pending,titleDirty,language]);
 function open(next:View){if(next!==view)window.location.hash=urlHash(next);}

 useEffect(()=>{
  if(view==='family'||!shelf||saveState==='loading'||saveState==='saving')return;
  let alive=true;
  // Keep the accepted list during a refresh. When a document opens and its
  // revision becomes ready, replacing the list with null briefly removes the
  // focused project and loses a click; open/trash already revalidate the slot.
  setShelfFailed(false);
  void shelf.list().then(rows=>{if(alive)setEntries(rows);},()=>{if(alive){setEntries(null);setShelfFailed(true);}});
  return ()=>{alive=false;};
 },[shelf,view,shelfRefresh,saveState]);
 const switchUnsafe=saveState==='loading'||saveState==='saving'||saveState==='storeConflict'||
  (saveState==='error'&&(!readFailed||!!history?.before.length))||titleDirty;
 const switchBlocked=switchUnsafe||!!pending;
 const labBlocked=!!shelf&&(switchBlocked||shelfBusy);
 const forkLabel=language==='ru'?'Сохранить правки как отдельный проект':'Өзгерістерді бөлек жобаға сақтау';
 const forkHint=language==='ru'?'Другая версия останется на месте.':'Басқа нұсқа өзгеріссіз қалады.';
 // A press right after the page opens, while the last project is still being read, waits for it instead of getting lost.
 const settling=saveState==='loading'||saveState==='saving';
 const asked=useRef<{at:string;again:()=>void;drop?:()=>void}|undefined>(undefined);
 function shelfReady(again?:()=>void,drop?:()=>void){
  if(shelf&&!switchBlocked&&!shelfBusy&&!shelfOp.current)return true;
  if(shelf&&again&&settling&&!shelfBusy&&!shelfOp.current){asked.current?.drop?.();asked.current={at:window.location.hash,again,...(drop?{drop}:{})};}
  else{drop?.();if(shelf&&switchBlocked&&!settling)setMessage(st.blocked);}
  return false;
 }
 const canFork=!!p&&!pending&&!readFailed&&!titleDirty&&(saveState==='storeConflict'||saveState==='error');
 function detach(){
  setHistory(null);historyRef.current=null;setSaveState('local');
  setSelected(null);setTitleDirty(false);setEvidenceDirty(false);setActiveSlot(undefined);
 }
 function adopt(key:string,nextStore:IndexedStore){
  setHistory(null);historyRef.current=null;setSaveState('loading');
  setSelected(null);setMessage('');setTitleDirty(false);setEvidenceDirty(false);
  setActiveSlot(key);setStore(nextStore);shelf?.remember(key);
 }
 // Versions from another device arrive between edits, never into the middle of one.
 const deskNow=useRef({slot:activeSlot,blocked:true,reopen(_slot:string){}});
 useLayoutEffect(()=>{deskNow.current={slot:activeSlot,blocked:switchBlocked||evidenceDirty||shelfBusy||shelfOp.current,reopen(slot){
  if(!shelf)return;
  adopt(slot,shelf.open(slot));
  setMessage(language==='ru'?'Открыта более новая версия с другого устройства.':'Басқа құрылғыдағы жаңарақ нұсқа ашылды.');
 }};});
 useEffect(()=>platform==='web'?attachDesk({
  busy:slot=>slot===deskNow.current.slot&&deskNow.current.blocked,
  changed(slots){
   setShelfRefresh(n=>n+1);
   const {slot,blocked,reopen}=deskNow.current;
   if(slot&&slots.includes(slot)&&!blocked)reopen(slot);
  }
 }):undefined,[platform]);
 // Whoever opens the shelf expects to see what was made on the other device.
 useEffect(()=>{if(platform==='web'&&view==='projects'&&school.snapshot().user)void school.refresh();},[platform,view]);
 async function moveProject(entry:ShelfEntry,trash:boolean){
  if(!shelf?.localTrash||shelfOp.current||shelfBusy||switchBlocked||evidenceDirty)return;
  shelfOp.current=true;
  ++fileRead.current;
  setShelfBusy(true);setShelfFailed(false);setMessage('');
  try{
   await shelf.localTrash(entry,trash);
   if(entry.slot===activeSlot)detach();
   setShelfRefresh(n=>n+1);
   setMessage(language==='ru'?(trash?'Работа в корзине.':'Работа восстановлена.'):(trash?'Жоба себетке салынды.':'Жоба қалпына келтірілді.'));
  }catch{setShelfFailed(true);}
  finally{shelfOp.current=false;setShelfBusy(false);}
 }
 const originalSlot=platform==='web'?LEGACY_SLOT:'workspace';
 async function selectProject(slot?:string,fork=false,family:WorkKind='workshop',recovery?:LegacyResume,provided?:Project,ack?:()=>void,expected?:{id:string;kind:StudioKind}){
  if(!shelf||shelfOp.current||shelfBusy||(fork?!canFork:provided?switchUnsafe:switchBlocked))return;
  if(!expected&&!recovery&&slot!==undefined&&slot===activeSlot){setNotebookFocus(undefined);open(retainedView(ownWorkView(p)));return;}
  if(slot!==undefined&&evidenceDirty&&!window.confirm(nav.leave))return;
  setNotebookFocus(undefined);
  const toCreate=provided??(fork?p:slot===undefined?blankProject(family):null);
  shelfOp.current=true;
  ++fileRead.current;
  setShelfBusy(true);setShelfFailed(false);
  let opened:View|null=null;
  try {
   if(!slot&&!toCreate)throw new Error('No guest project to save');
   if(recovery&&!recovery.current())throw new Error('Draft changed');
   const key=slot??await shelf.create(toCreate!);
   const nextStore=shelf.open(key);
   const loaded=await nextStore.load();
   if(!loaded&&!(recovery&&slot===originalSlot))throw new Error('Project is missing');
   if(expected&&(loaded?.id!==expected.id||ownWorkView(loaded)!==expected.kind))throw new Error('Different project');
   // Recovery never promotes the working copy. The empty original slot can
   // be opened as-is. If occupied, a deliberate move creates a separate
   // blank project and only then transfers the selected local journal.
   if(recovery&&loaded&&(slot!==undefined||!recovery.transfer(key,loaded)))throw new Error('Draft not moved');
   adopt(key,nextStore);
   const kind=loaded?ownWorkView(loaded):family;
   opened=retainedView(kind);
  }catch{setShelfFailed(true);}
  finally{shelfOp.current=false;setShelfBusy(false);}
  if(opened){
   const route='#'+urlHash(opened);
   window.history.pushState(null,'',route);
   if(platform==='web')lastWebAddress.current=window.location.href;
   setActiveHash(route);setView(opened);
   ack?.();
  }
 }

 async function previousVersions(slot:string,head:number){
  if(!shelf||shelfOp.current||shelfBusy||switchBlocked)throw new Error('Shelf is busy');
  return readVersions(shelf.open(slot),head,language,doc=>{
   const work=ownWorkView(doc);
   return {work,data:probeTool(work)?doc.extensions?.[studioTools[work][1]]:null};
  });
 }

 async function duplicateProject(slot:string,revision?:number){
  if(!shelf||shelfOp.current||shelfBusy||switchBlocked)return;
  shelfOp.current=true;
  setShelfBusy(true);setShelfFailed(false);setMessage('');
  try {
   const reader=shelf.open(slot);
   const latest=await reader.load();
   if(revision!==undefined&&(reader.revision!==entries?.find(row=>row.slot===slot)?.revision||revision>=reader.revision))throw new Error('Stale history');
   const source=revision===undefined?latest:await reader.readRevision(revision);
   if(!source)throw new Error('Missing committed project');
   const suffix=(revision===undefined?'':' · v'+revision)+(language==='ru'?' · копия':' · көшірме');
   const title=source.title.slice(0,120-suffix.length).replace(/[\uD800-\uDBFF]$/u,'')+suffix;
   const copy=decodeProject(encodeProject({...source,title,id:crypto.randomUUID()}));
   await shelf.create(copy);
   setShelfRefresh(n=>n+1);setMessage(language==='ru'?'Отдельная копия сохранена.':'Бөлек көшірме сақталды.');
  }catch{setShelfFailed(true);}
  finally{shelfOp.current=false;setShelfBusy(false);}
 }

 function startV1(tool:V1Tool,seed?:unknown,ack?:()=>void,origin?:{title:string;state:EarthState;evidence?:EarthEvidenceSnapshot}|{record:CharynRecord}|{observatory:{title:string; replay:LabReplay}}){
  const earth=origin&&'state' in origin?origin:undefined;
  const historySource=origin&&'record' in origin?origin.record:undefined;
  if(!shelf||switchBlocked||shelfBusy)return;
  if(evidenceDirty&&!window.confirm(nav.leave))return;
  if((historySource&&(tool!=='guide'||!isCharynRecord(historySource)))||
     (earth&&(tool!=='guide'||!isEarthState(earth.state)||
     (earth.evidence!==undefined&&!isEarthEvidenceSnapshot(earth.evidence,earth.state))))||
     (seed!==undefined&&(tool==='light'?!validateLightArtifact(seed):tool==='guide'?!isGuide(seed):true))){
   setMessage(language==='ru'?'Эта проба не подходит для инструмента.':'Бұл сынама құралға сай емес.');return;
  }
  const kind=tool==='plan'?'workshop':tool;
  const observatory=origin&&'observatory' in origin?origin.observatory:undefined;
  if(observatory&&(tool!=='guide'||!isLabReplay(observatory.replay)))return;
  const blank=blankProject(kind,tool==='guide'&&view==='explore'&&!earth&&!observatory?(historySource?'charyn':atlasSource):undefined);
  let draft=seed!==undefined&&probeTool(tool)?setProjectExtension(blank,studioTools[tool][1],seed):blank;
  if(observatory)draft=setProjectExtension({...draft,title:observatory.title},observatoryKey,observatory.replay);
  if(earth){
   draft=setProjectExtension({...draft,title:nav.guide+' · '+earth.title},earthKey,earth.state);
   if(earth.evidence)draft=setProjectExtension(draft,earthEvidenceKey,earth.evidence);
  }
  if(historySource)draft=setProjectExtension({...draft,title:nav.guide+' · '+(language==='ru'?'Чарын':'Шарын')},charynKey,historySource);
  void selectProject(undefined,false,kind,undefined,draft,ack);
 }

 function saveCoverProject(print:PrintPlan){
  if(!shelf||switchBlocked||shelfBusy||shelfOp.current||!isPrint(print))return;
  const title=print.title.trim()||nav.print;
  const work=newToolProject(title,{[kindKey]:'print',[studioTools.print[1]]:print});
  void selectProject(undefined,false,'print',undefined,work,()=>setCoverTrail(false));
 }

 function startWorkshop(tool:WorkshopTool){
  if(tool==='lunar'){
   if(shelf&&!shelfBusy&&!switchBlocked&&(!evidenceDirty||window.confirm(nav.leave)))void selectProject(undefined,false,'lunar');
  }else startV1(tool);
 }
 const canCreateDemo=!!shelf&&!shelfBusy&&!switchBlocked&&!evidenceDirty;
 function createDemoCopy(value:SpaceProject,journal:JournalEntry[],title:string){
  // Always allocate a new guest slot. No current work, even an empty slot,
  // is a destination for a sample. Repeated clicks are gated by shelfOp.
  if(!canCreateDemo||shelfOp.current||!isSpaceProject(value)||!isSpaceJournal(journal))return;
  try{
   const sample=newToolProject(title,{[kindKey]:'lunar',[SPACE_LAB_KEY]:value,[SPACE_JOURNAL_KEY]:journal,'space-demo-v1':true});
   void selectProject(undefined,false,'lunar',undefined,sample);
  }catch{setMessage(t.invalid);}
 }
 useLayoutEffect(()=>{openDemo.current=createDemoCopy;});
 useLayoutEffect(()=>()=>{demoEpoch.current++;},[view,activeSlot,language]);
 async function startLibraryDemo(){
  if(!canCreateDemo||demoPending.current)return;
  demoPending.current=true;setDemoLoading(true);
  const epoch=demoEpoch.current;
  try{
   const {createSpaceDemo,spaceDemoTitle}=await import('./space-demo');
   if(epoch!==demoEpoch.current)return;
   const {project,journal}=createSpaceDemo(language);
   openDemo.current?.(project,journal,spaceDemoTitle(language));
  }catch{if(epoch===demoEpoch.current)setMessage(t.invalid);}
  finally{
   demoPending.current=false;
   if(mounted.current)setDemoLoading(false);
  }
 }

 function updatePath(change:(value:PathState)=>PathState|null){
  const current=readPath();if(!current)return false;
  const next=change(current);if(!next||!writePath(next,current))return false;
  setPathState(next);return true;
 }

 useEffect(()=>{
  const d=modal.current;
  if(pending&&d&&!d.open)d.showModal();
  if(!pending&&d?.open)d.close();
 },[pending]);

 useEffect(()=>{
  if(!(evidenceDirty||saveState==='saving'||saveState==='error'||saveState==='storeConflict'||titleDirty))return;
  const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true;};
  window.addEventListener('beforeunload',warn);
  return ()=>window.removeEventListener('beforeunload',warn);
 },[saveState,titleDirty,evidenceDirty]);

 function save(next:Project,ack?:()=>void){
  if(readFailed)return;
  const generation=++lastWrite.current;
  setSaveState('saving');
  serial.current=serial.current.catch(()=>{}).then(()=>store.save(next)).then(()=>{
   if(mounted.current&&lastWrite.current===generation)setSaveState('saved');
   // A specific local draft is retired only by its own durable write.
   // A later edit or project switch cannot be acknowledged by this callback.
   ack?.();
  },(error:unknown)=>{
   if(mounted.current&&lastWrite.current===generation)setSaveState(error instanceof Error&&error.name==='VersionError'?'storeConflict':'error');
  });
 }
 function setNext(h:History,ack?:()=>void){
  historyRef.current=h;setHistory(h);
  if(selected && (h.present.v!==1||!planObjects(h.present).some(v=>v.id===selected)))setSelected(null);
  setMessage(''); save(h.present,ack);
 }
 function edit(command:Parameters<typeof apply>[1],ack?:()=>void){
  const h=historyRef.current;if(!h||(ack&&readFailed))return false;
  try {
   const next=apply(h.present,command);
   if(encodeProject(next)===encodeProject(h.present))return false;
   setNext({present:next,before:[...h.before.slice(1-limit),h.present],after:[]},ack);
   return true;
  }catch {setMessage(h.present.v===1?planRejection(h.present,command,language,t.blocked):t.blocked);return false;}
 }
 function undo(){
  const h=historyRef.current;const back=h?.before.at(-1);if(!h||!back)return;
  setNext({present:back,before:h.before.slice(0,-1),after:[h.present,...h.after]});
 }
 function redo(){
  const h=historyRef.current;const forward=h?.after[0];if(!h||!forward)return;
  setNext({present:forward,before:[...h.before,h.present],after:h.after.slice(1)});
 }
 function add(kind:Kind,copy?:Item){
  const h=historyRef.current;if(h?.present.v!==1||ownWorkView(h.present)!=='workshop')return;
  const [width,depth]=copy?[copy.width,copy.depth] as const:size[kind];const {room,items}=h.present;
  const id=crypto.randomUUID();
  const maxX=room.width-width, maxY=room.depth-depth;
  if(maxX<0||maxY<0){
   setMessage(language==='ru'?'Предмет не помещается. Нужно не меньше '+width+' × '+depth+' см.':'Зат сыймайды. Кемінде '+width+' × '+depth+' см қажет.');return;
  }
  const cover=kind==='rug';
  const neighbours=cover?planRugs(h.present)??[]:items;
  let x=Math.min(maxX,copy?copy.x+copy.width+10:cover?50:70), y=Math.min(maxY,copy?.y??(cover?45:65));
  const xs=[x,0,maxX,...neighbours.map(i=>i.x+i.width+10).filter(v=>v<=maxX)].slice(0,24);
  const ys=[y,0,maxY,...neighbours.map(i=>i.y+i.depth+10).filter(v=>v<=maxY)].slice(0,24);
  find:for(const top of ys)for(const left of xs){
   const candidate={x:left,y:top,width,depth};
   if(neighbours.every(i=>!floorIntersection(i,candidate))){x=left;y=top;break find;}
  }
  if(edit({type:'add',item:{id,kind,label:copy?.label??t[kind],width,depth,x,y}}))setSelected(id);
 }
 function rename(title:string,ack:()=>void){return edit({type:'title',title},ack);}
 function move(id:string,x:number,y:number){edit({type:'move',id,x,y});}
 function nudge(o:Item,dx:number,dy:number){
  const room=historyRef.current?.present.v===1?historyRef.current.present.room:null;
  if(!room)return;
  const x=Math.max(0,Math.min(room.width-o.width,o.x+dx)), y=Math.max(0,Math.min(room.depth-o.depth,o.y+dy));
  if(x===o.x && y===o.y)setMessage(language==='ru'?'Предмет уже у стены. Попробуй другое направление.':'Зат қабырғаға тіреліп тұр. Басқа бағытты таңда.');
  else move(o.id,x,y);
 }
 function saveCopy(){
  const project=historyRef.current?.present;if(!project)return;
  try {
   const url=URL.createObjectURL(new Blob([encodeProject(project)],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download='bagyt-project.json';document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),4000);
   setMessage(language==='ru'?'Скачивание запрошено. Проверь папку загрузок.':'Жүктеп алу сұралды. Жүктеулер қалтасын тексер.');
  } catch {setMessage(t.invalid);}
 }
 function showSpaceCopy(){
  const project=historyRef.current?.present;
  if(!project||view!=='lunar'||toolDraftDirty||saveState!=='saved')return;
  try{
   const document=encodeProject(project);
   if(new TextEncoder().encode(document).length>PROJECT_FILE_LIMIT)throw new Error();
   setTransfer({document});
  }catch{setMessage(t.invalid);}
 }
 async function importFile(e:ChangeEvent<HTMLInputElement>){
  const file=e.target.files?.[0]; e.target.value='';
  if(!file)return;
  const reading=++fileRead.current;
  try {
   if(file.size>PROJECT_FILE_LIMIT)throw new Error();
   const bytes=await file.arrayBuffer();
   if(reading!==fileRead.current)return;
   const imported=decodeProject(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   setPasteImport(false);setPending(imported);setMessage('');
  } catch {if(reading===fileRead.current)setMessage(t.invalid);}
 }
 function closeImport(){setPending(null);setPasteImport(false);setTimeout(()=>importButton.current?.focus(),0);}
 function saveArtifact(key:string,e:unknown,ack?:()=>void){
  const h=historyRef.current;if(!h||readFailed)return false;
  if(ownWorkView(h.present)!==requiredWork(view))return false;
  try {
   const next=setProjectExtension(h.present,key,e);
   if(encodeProject(next)===encodeProject(h.present)){setEvidenceDirty(false);return true;}
   setNext({present:next,before:[...h.before.slice(1-limit),h.present],after:[]},ack);
   setEvidenceDirty(false);
   return true;
  }catch{setMessage(t.invalid);return false;}
 }
 function amendWorkspace(value:unknown){
  const h=historyRef.current;
  if(!h||!isStudioKind(view)||ownWorkView(h.present)!==view)return null;
  const module=studioModules[view];
  if(!module.validate(value))return null;
  return setProjectExtension(h.present,module.manifest.documentKey,JSON.parse(JSON.stringify(value)));
 }
 function saveWorkspace(value:unknown,ack:()=>void){
  const h=historyRef.current;
  if(!h||readFailed)return false;
  try{
   const next=amendWorkspace(value);
   if(!next)return false;
   if(encodeProject(next)===encodeProject(h.present)){
    if(saveState==='saved')ack();else save(h.present,ack);
   }else setNext({present:next,before:[...h.before.slice(1-limit),h.present],after:[]},ack);
   return true;
  }catch{setMessage(t.invalid);return false;}
 }
 function exportWorkspace(value:unknown){
  try{const next=amendWorkspace(value);return next?encodeProject(next):null;}catch{return null;}
 }
 function copyWorkspace(title:string,value:unknown){
  if(!shelf||(switchBlocked&&!canFork)||shelfBusy||!isStudioKind(view)){setMessage(t.invalid);return;}
  try{
   const source=amendWorkspace(value);
   if(!source)throw new Error('Invalid project');
   const copy=decodeProject(encodeProject({...source,title,id:crypto.randomUUID()}));
   void selectProject(undefined,canFork,view,undefined,copy);
  }catch{setMessage(t.invalid);}
 }
 function saveEvidence(e:EvidenceArtifact){return saveArtifact('exhibit-evidence-v1',e);}
 function recoverLunar(value:SpaceProject,journal?:JournalEntry[]){
  const h=historyRef.current;
  if(!h||readFailed||view!=='lunar'||(saveState!=='storeConflict'&&saveState!=='error'))return null;
  try{
   const copy=prepareSpaceProject(h.present,value,journal);
   return copy?encodeProject(copy):null;
  }catch{return null;}
 }
 function saveLunar(value:SpaceProject,ack:()=>void,journal?:JournalEntry[]){
  const h=historyRef.current;
  if(!h||readFailed||view!=='lunar')return false;
  try{
   const next=prepareSpaceProject(h.present,value,journal);
   if(!next)return false;
   if(encodeProject(next)===encodeProject(h.present)){
    if(saveState==='saved')ack();else save(h.present,ack);
    return true;
   }
   // A successful earlier write must not clear a subsequent edit in the studio.
   setNext({present:next,before:[...h.before.slice(1-limit),h.present],after:[]},ack);
   return true;
  }catch{setMessage(t.invalid);return false;}
 }
 function replace(){
  if(!pending)return;
  const old=historyRef.current?.present;
  if(pasteImport||view==='projects'||view==='studio'||pending.v!==old?.v||ownWorkView(pending)!==ownWorkView(old??null)){
   if(!shelf)return;
   const imported=pending;
   closeImport();
   // A confirmed import of a different family never repurposes the current slot.
   void selectProject(undefined,false,'workshop',undefined,imported);
   return;
  }
  setNext({present:pending,before:old?[old]:[],after:[]});setSelected(null);closeImport();
 }
 const count=objects.length;
 const importKind=pending?ownWorkView(pending):null;
 const separateImport=!!pending&&(pasteImport||view==='projects'||view==='studio'||pending.v!==p?.v||importKind!==ownWorkView(p));
 const separateImportLabel=language==='ru'?'Импортировать отдельным проектом':'Бөлек жоба ретінде импорттау';
 const titleCounts=new Map<string,number>();
 for(const item of entries??[])if(item.title!==null)titleCounts.set(item.title,(titleCounts.get(item.title)??0)+1);
 const shownSave=saveState==='storeConflict'||saveState==='error'?saveState:evidenceDirty||titleDirty?'changed':saveState;
 const [Studio,workKey]=creative(view)?studioTools[view]:[null,''] as const;
 const requestedWork=requiredWork(view);
 const currentWork=ownWorkView(p);
 const earthView=p?.extensions?.[earthKey];
 const savedEarth=currentWork==='guide'&&isEarthState(earthView)?earthView:undefined;
 const comparison=p?.extensions?.[earthEvidenceKey];
 // Never substitute the current Atlas session for an absent or incompatible comparison.
 const savedComparison=savedEarth&&isEarthEvidenceSnapshot(comparison,savedEarth)?comparison:undefined;
 const historyRecord=p?.extensions?.[charynKey];
 const savedCharyn=currentWork==='guide'&&!savedEarth&&p?.extensions?.[fieldKey]==='charyn'&&isCharynRecord(historyRecord)?historyRecord:undefined;
 const observation=p?.extensions?.[observatoryKey];
 const savedObservatory=currentWork==='guide'&&isLabReplay(observation)?observation:undefined;
 const brief=p?.extensions?.[fieldKey]==='charyn'&&creative(view)?fieldBrief(language,view):undefined;
 const currentToolLabel=currentWork==='preserved'?preservedLabel:workTitle(currentWork);
 const differentWork=!!requestedWork&&(p?requestedWork!==currentWork:saveState==='local');
 const toolDraftDirty=evidenceDirty||titleDirty;
 const launchLabel=language==='ru'?'Начать отдельную работу':'Бөлек жұмысты бастау';
 const conflictIds=new Set<string>();
 if(stats)for(const [a,b] of stats.overlaps){conflictIds.add(a);conflictIds.add(b);}
 const pair=(selected&&stats?.overlaps.find(([a,b])=>a===selected||b===selected))||stats?.overlaps[0];
 const toolsLabel=language==='ru'?'Файл и название проекта':'Файл және жоба атауы';
 const desktopWorkbench=platform==='desktop'&&view==='workshop'&&!differentWork&&!!DesktopLayout;
 const desktopDocument=platform==='desktop'&&!differentWork&&(desktopWorkbench||probeTool(view)||view==='print'||view==='lunar')&&!!DesktopDocuments;
 const PlanLayout=desktopWorkbench?DesktopLayout:StandardPlan;
 const planLabel=(name:Parameters<PlanCommandLabel>[0])=>desktopWorkbench&&desktopLabel?desktopLabel(name,t[name]):t[name];
 const pocket=platform==='mobile';
 const limitedSlot=activeSlot??p?.id;
 const inPath=!!limitedSlot&&!!pathState?.pins.includes(limitedSlot);
 function togglePortfolio(slot:string,tool:V1Tool){
  if(!updatePath(value=>({...value,pins:inPath?value.pins.filter(id=>id!==slot):[...new Set([...value.pins,slot])]}))){setMessage(st.failed);return;}
  if(inPath)void removeV1Thumbnail(slot);else void storeV1Thumbnail(slot,tool);
 }
 const section:V1Section|'settings'|'family'|'learn'|'studio'|'community'|'account'=view==='account'?'account':view==='home'||view==='cover'||view==='shift'?'home':view==='explore'||view==='knowledge'?'atlas':view==='projects'?'projects':view==='path'?'path':view==='settings'?'settings':view==='family'?'family':view==='learn'||view==='reading'?'learn':view==='community'?'community':view==='studio'||view==='engineering'||view==='intelligence'||view==='lunar'||isStudioKind(view)?'studio':'workshop';
 const english=language==='ru';
 // "Continue" returns to the exact step; an ordinary lesson link starts at its first screen.
 const [continued,setContinued]=useState<{lesson:string;point:string}>();
 const continueLesson=(lesson:string,point?:string)=>setContinued(point?{lesson,point}:undefined);
 useEffect(()=>{
  const next=/^#learn\/([a-z][a-z-]{0,45})$/.exec(activeHash)?.[1];
  if(next)setContinued(old=>old&&old.lesson!==next?undefined:old);
 },[activeHash]);
 const chooseLesson=(id:string)=>{if(/^[a-z][a-z-]{0,45}$/.test(id))goHash('#learn/'+id);};
 const startSpatial=(sample=false,fromLesson=false)=>{
  if(!shelfReady(view==='spatial'?undefined:()=>starters.current.spatial(sample,fromLesson)))return;
  const title=sample?(english?'Лаборатория конвейеров':'Конвейерлер зертханасы'):nav.spatial;
  const draft=newToolProject(title,{[kindKey]:'spatial',[SPATIAL_KEY]:sample?sampleSpatial(language):emptySpatial()});
  void selectProject(undefined,false,'spatial',undefined,draft,()=>setSceneLessonSlot(fromLesson));
 };
 const startResearch=(kind:ResearchKind,forceNew=false)=>{
  if(!shelfReady(forceNew?undefined:()=>starters.current.research(kind)))return;
  if(currentWork===kind&&!forceNew){open(kind);return;}
  void selectProject(undefined,false,kind);
 };
 const startLab=(lab:'space'|'engineering'|'intelligence')=>{
  if(lab==='space'&&shelf){startResearch('astro-research');return;}
  if(lab==='intelligence'&&shelf){startResearch('int-research');return;}
  if(lab==='engineering'&&shelf){
   if(currentWork==='spatial')open('spatial');else startSpatial();
   return;
  }
  goHash('#studio/'+lab);
 };
 const learningOwner=useRef<{slot?:string;document?:string;ready:boolean}>({ready:false});
 learningOwner.current={slot:activeSlot,document:p?.id,ready:view==='learn'&&currentWork==='astro-research'&&!shelfBusy&&!readFailed};
 function learningEvidenceSource(lesson:string){
  const {slot,document,ready}=learningOwner.current;
  if(lesson!=='stellar-distance'||!shelf||!slot||!document||!ready)return;
  return {document,open:()=>shelf.open(slot),isCurrent:()=>{
   const now=learningOwner.current;return now.ready&&now.slot===slot&&now.document===document;
  }};
 }
 const canOpenFormula=!!shelf&&!labBlocked&&!shelfFailed&&!readFailed;
 async function openFormula({lesson,point,example}:{lesson:string;point:string;example:unknown}){
  if(!canOpenFormula||shelfOp.current||!/^step:[a-z][a-z0-9-]{0,45}$/.test(point))return false;
  const draft=formulaLessonProject(example,language);
  if(!draft)return false;
  const module=studioModules[draft.kind];
  if(!module.manifest.platforms.includes(platform)||!module.validate(draft.value))return false;
  const doc=newToolProject(draft.title,{[kindKey]:draft.kind,[module.manifest.documentKey]:draft.value});
  let opened=false;
  await selectProject(undefined,false,draft.kind,undefined,doc,()=>{
   setReturnLesson(lesson);setLessonInstrument(undefined);
   setFormulaVisit({lesson,point,documentId:doc.id,tool:draft.tool,returning:false});
   opened=true;
  });
  return opened;
 }
 const practice=(route:string,id:string)=>{
  setReturnLesson(id);setPracticeEvidence(undefined);
  if(route==='atlas:earth')openNode('phenomenon:space-earth');
  if(route==='atlas:moon')goHash('#atlas/moon');
  if(route==='learning:reading')goHash('#learn/reading');
  if(route==='cover:design'){
   if(printLessonSlot&&printLessonSlot===activeSlot&&currentWork==='print')open('print');
   else{setCoverTrail(true);goHash('#create/cover');}
  }
 };
 const lessonFromHash=activeHash==='#learn/today'?undefined:/^#learn\/([a-z][a-z-]{0,45})$/.exec(activeHash)?.[1];
 const labTrackOwner=useRef<{slot?:string;document?:string;kind?:WorkKind|'preserved';lesson?:string}>({});
 labTrackOwner.current=view==='learn'&&!shelfBusy&&!readFailed?
  {slot:activeSlot,document:p?.id,kind:currentWork,lesson:lessonFromHash}:{};
 async function learningLabReport(id:LabTrack,conclusion:string){
  const spec=labTracks[id],{slot,document,kind,lesson}=labTrackOwner.current;
  if(!shelf||!spec||kind!==spec.kind||lesson!==spec.final||!slot||!document)return null;
  return readCommittedLabReport({slot,document,kind,documentKey:studioModules[kind].manifest.documentKey,
   open:()=>shelf.open(slot),isCurrent:()=>{
    const next=labTrackOwner.current;
    return next.slot===slot&&next.document===document&&next.kind===kind&&next.lesson===lesson;
   }},id,conclusion);
 }
 async function openLearningLab(id:LabTrack,result?:LabTrackReport):Promise<boolean>{
  const spec=labTracks[id];
  if(!spec||!shelf||!studioModules[spec.kind].manifest.platforms.includes(platform))return false;
  if(settling&&!shelfBusy&&!shelfOp.current)return new Promise<boolean>(done=>{shelfReady(()=>done(starters.current.learning(id,result)),()=>done(false));});
  if(switchBlocked||shelfBusy||shelfOp.current)return false;
  const {kind,final}=spec;
  const handoff=()=>{setFormulaVisit(undefined);setReturnLesson(final);setLessonInstrument(id==='space'?{lesson:final,tool:'photometry'}:undefined);};
  if(result){
   if(result.track!==id)return false;
   let opened=false;
   await selectProject(result.slot,false,kind,undefined,undefined,()=>{handoff();opened=true;},{id:result.project,kind});
   return opened;
  }
  if(p&&currentWork===kind){handoff();open(kind);return true;}
  const module=studioModules[kind],title=module.manifest.title[language];
  const draft=newToolProject(title,{[kindKey]:kind,[module.manifest.documentKey]:kind==='spatial'?sampleSpatial(language):module.draft()});
  let opened=false;
  await selectProject(undefined,false,kind,undefined,draft,()=>{handoff();opened=true;});
  return opened;
 }
 const study=studyFromHash(activeHash);
 const knowledgeRoute=knowledgeAddress(activeHash);
 function openKnowledgeNotebook(id?:ActivityId){
  if(!shelfReady(()=>starters.current.notebook(id)))return;
  const kind='knowledge-notebook',module=studioModules[kind];
  const saved=p?.extensions?.[module.manifest.documentKey];
  setStudyTrail(knowledgeRoute&&knowledgeRoute!=='index'?knowledgeRoute:undefined);
  if(p&&currentWork===kind&&isKnowledgeNotebook(saved)){setNotebookFocus(id?{project:p.id,activity:id}:undefined);open(kind);return;}
  if(!id){startResearch(kind);return;}
  const notebook=newToolProject(module.manifest.title[language],{[kindKey]:kind,[module.manifest.documentKey]:emptyKnowledgeNotebook(id)});
  void selectProject(undefined,false,kind,undefined,notebook);
  setNotebookFocus({project:notebook.id,activity:id});
 }
 const starters=useRef({spatial:startSpatial,research:startResearch,learning:openLearningLab,notebook:openKnowledgeNotebook});
 useLayoutEffect(()=>{starters.current={spatial:startSpatial,research:startResearch,learning:openLearningLab,notebook:openKnowledgeNotebook};});
 useEffect(()=>{
  const next=asked.current;
  if(!next||settling||shelfBusy||shelfOp.current)return;
  asked.current=undefined;
  if(next.at===window.location.hash)next.again();else next.drop?.();
 });
 const studyTarget:StudyTarget|undefined=isStudioKind(view)&&view!=='knowledge-notebook'?{kind:'tool',id:view}:view==='learn'&&lessonFromHash?{kind:'lesson',id:lessonFromHash}:
  view==='reading'?{kind:'reading'}:view==='cover'?{kind:'cover'}:
  view==='explore'&&v1Node(atlasNode,language)?{kind:'atlas',id:atlasNode as Extract<StudyTarget,{kind:'atlas'}>['id']}:undefined;
 const sourcePath=studyTrail?getStudyPath(studyTrail):undefined;
 const sourceNode=knowledgeNode(studyTrail);
 const relevantStudy=sourcePath??(view==='knowledge-notebook'?sourceNode:sourceNode?.action&&studyTarget&&sameTarget(sourceNode.action,studyTarget)?sourceNode:undefined);
 const localStudy=studyTarget?studyFor(studyTarget):undefined;
 const canReturnStudy=view==='learn'||view==='reading'||view==='explore'||(view==='cover'&&!!relevantStudy)||isStudioKind(view);
 const shownStudy=canReturnStudy?(relevantStudy??localStudy):undefined;
 const directKnowledge=studyTarget?knowledgeLinksFor(studyTarget).filter(n=>n.id!==shownStudy?.id):[];
 function openStudyAction(target:StudyTarget,originId?:string){
  const from=knowledgeNode(originId)??study;
  if(from)setStudyTrail(from.id);
  switch(target.kind){
   case 'atlas':if(target.href)goHash(target.href);else openNode(target.id);break;
   case 'lesson':chooseLesson(target.id);break;
   case 'reading':goHash('#learn/reading');break;
   case 'cover':goHash('#create/cover');break;
   case 'tool':if(target.id==='spatial')startLab('engineering');else if(shelf)startResearch(target.id);else goHash('#studio');break;
  }
 }
 const studioSurface=platform==='desktop'&&(section==='studio'||view==='library');
 const studioFrame=(platform==='desktop'&&(view==='studio'||view==='engineering'||view==='intelligence'||view==='lunar'||isStudioKind(view)))||
   (platform==='web'&&!compact&&(isStudioKind(view))&&!!p&&!differentWork);
 const compactStudioTrail=!studioFrame&&(compact||pocket)&&isStudioKind(view)&&
  view!=='knowledge-notebook'&&!!p&&!differentWork&&(!!shownStudy||directKnowledge.length>0);
 const lessonTrail=view==='learn'&&!!lessonFromHash&&(!!shownStudy||directKnowledge.length>0);
 const toolLabel=(tool:WorkshopTool)=>tool==='plan'?(language==='ru'?'План пространства':'Кеңістік жоспары'):nav[tool];
 function selectAtlas(id:string,source:'charyn'|null|undefined=atlasSource){
  if(id&&!atlasTopic(id,language))return false;
  if(platform==='web'){
   if(view!=='explore'&&(shelfBusy||((evidenceDirty||titleDirty)&&!window.confirm(nav.leave))))return false;
   if(view==='explore'&&id===atlasNode&&(source??undefined)===atlasSource)return true;
   const address=new URL(window.location.href);
   address.hash=urlHash('explore');
   if(id)address.searchParams.set('topic',id);else address.searchParams.delete('topic');
   if(source)address.searchParams.set('source',source);else address.searchParams.delete('source');
   // Start a public visit, not a copy of the previously selected experiment
   // or of its history state. The preceding entry stays available to Back.
   address.searchParams.delete(earthLaunchQuery);address.searchParams.delete('depth');
   window.history.pushState(null,'',address);
   lastWebAddress.current=address.href;lastWebLight.current=undefined;
   setActiveHash(address.hash);setEarthLaunch(undefined);setLightDepth(undefined);
   if(view!=='explore'){
    setEvidenceDirty(false);setTitleDirty(false);setView('explore');
   }
  }else{
   // Preserve the native port's named chapter and hash handling.
   if(activeHash==='#atlas/moon'||activeHash==='#atlas/charyn'){
    const address=new URL(window.location.href);
    address.hash=urlHash('explore');
    window.history.replaceState(window.history.state,'',address);
    setActiveHash(address.hash);
   }
   if(window.history.state?.bagytEarthFindingV1){
    window.history.replaceState({...window.history.state,bagytEarthFindingV1:undefined},'');
   }
  }
  setFreshEntry(false);setReplaySlot(undefined);setAtlasNode(id);setAtlasSource(source??undefined);
  return true;
 }
 const openNode=(id:string,source?:'charyn')=>{
  if(!selectAtlas(id,source??null))return false;
  if(platform!=='web')open('explore');
  return true;
 };
 const visitFromCover=(stop:CoverStop)=>{
  setCoverTrail(true);
  if(stop==='path')goHash('#path');
  else if(stop==='lesson')chooseLesson('station-scale');
  else if(stop==='contrast-lesson'){setPrintLessonSlot(undefined);chooseLesson('cover-contrast');}
  else openNode(stop==='design'?'profession:print-art':'concept:print-contrast');
 };
 const navigate=(next:V1Section)=>{if(next==='atlas')openNode('');else open(next==='workshop'?'library':next);};
 const Home=platform==='mobile'&&MobileHome?MobileHome:V1Home;
 const projectLinks=switchBlocked||shelfBusy?[]:entries?.flatMap((row,i)=>row.title?[{slot:row.slot,title:row.title+((titleCounts.get(row.title)??0)>1?' · #'+(i+1):''),open:()=>void selectProject(row.slot)}]:[]);
 async function loadSearchProjects(){
  if(!shelf||switchBlocked||shelfBusy||shelfOp.current)return [];
  const rows=(await shelf.list()).filter(row=>!row.trashed&&!!row.title&&typeof row.revision==='number');
  const totals=new Map<string,number>();for(const row of rows)totals.set(row.title!,(totals.get(row.title!)??0)+1);
  return rows.map((row,i)=>({title:row.title!+((totals.get(row.title!)??0)>1?' · #'+(i+1):''),open:async()=>{
   // A result is a hint, not authority to re-open a removed or older revision.
   const current=(await shelf.list()).find(item=>item.slot===row.slot);
   if(!current||current.trashed||current.revision!==row.revision||current.title!==row.title||current.stamp!==row.stamp)return false;
   await selectProject(row.slot);return true;
  }}));
 }

 useEffect(()=>{
  if(!activeSlot||!p||differentWork||!requestedWork||!isStudioKind(requestedWork)||readFailed||saveState!=='saved')return;
  const next=[...new Set([activeSlot,...readRecentStudio(),...recentStudioSlots])].slice(0,8);
  if(next.some((slot,i)=>slot!==recentStudioSlots[i])||next.length!==recentStudioSlots.length){
   setRecentStudioSlots(next);
   try{localStorage.setItem(recentStudioKey,JSON.stringify(next));}catch{ /* Session recents still work. */ }
  }
  setOpenStudioSlots(open=>withOpenProject(open,activeSlot));
 },[activeSlot,p,differentWork,requestedWork,readFailed,saveState,recentStudioSlots]);
 const recentStudioProjects=recentStudioSlots.flatMap(slot=>{
  const row=projectLinks?.find(link=>link.slot===slot);
  return row?[row]:[];
 });
 useEffect(()=>{storeOpenProjects(openStudioSlots);},[openStudioSlots]);
 const forgetStudioTab=(slot:string)=>setOpenStudioSlots(open=>open.filter(item=>item!==slot));
 useEffect(()=>{
  const slot=closingStudio.current;closingStudio.current=undefined;
  if(slot&&view==='studio')forgetStudioTab(slot);
 },[view]);
 const studioTabs=openStudioSlots.flatMap(slot=>{
  const at=entries?.findIndex(row=>row.slot===slot&&!row.trashed)??-1,title=at<0?undefined:entries![at]!.title;
  if(!title)return [];
  const active=slot===activeSlot&&!!p&&!differentWork&&isStudioKind(view);
  return [{slot,active,title:active?p!.title:title+((titleCounts.get(title)??0)>1?' · #'+(at+1):''),
   unsaved:active&&(evidenceDirty||!!pending||titleDirty||saveState==='error'||saveState==='storeConflict'),
   disabled:switchBlocked||shelfBusy,open:()=>void selectProject(slot),close:()=>closeStudioTab(slot,active)}];
 });
 function closeStudioTab(slot:string,active:boolean){
  if(!active){forgetStudioTab(slot);return;}
  const next=neighbourProject(studioTabs.map(tab=>tab.slot),slot);
  if(next)void selectProject(next,false,'workshop',undefined,undefined,()=>forgetStudioTab(slot));
  else{closingStudio.current=slot;open('studio');}
 }
 const studioChrome:StudioChromeProps|undefined=studioFrame?{
  language,
  title:(view==='lunar'||isStudioKind(view))&&p&&!differentWork?p.title:'',
  workspace:isStudioKind(view)?studioModules[view].manifest.workspace:view==='engineering'||view==='intelligence'?view:view==='lunar'?'space':'studio',
  onWorkspace:startLab,
  recentProjects:recentStudioProjects,
  openProjects:studioTabs,
  actions:{
   open:()=>open('projects'),
   close:()=>open(view==='studio'?'home':'studio'),
   preferences:()=>setPreferencesOpen(true),
   tutorials:()=>goHash('#learn'),
   knowledge:shownStudy?()=>goHash('#knowledge/'+shownStudy.id):()=>goHash('#knowledge'),
  },
 }:undefined;
 const savedResume=p&&saveState==='saved'&&!readFailed&&!trashed.some(row=>row.slot===activeSlot)?{title:p.title,open:()=>open(retainedView(currentWork))}:null;
 const inlineStudyTrail=(compactStudioTrail||lessonTrail)&&<aside className="study-inline-context"
   data-studio-inline-context={compactStudioTrail||undefined} data-learning-inline-context={lessonTrail||undefined}
   aria-label={lessonTrail?(english?'Связи урока':'Сабақтың байланыстары'):
     (english?'Учебный контекст рабочей сцены':'Жұмыс көрінісінің оқу мәнмәтіні')}>
    {shownStudy&&!lessonTrail&&<a data-study-back={shownStudy.id} href={'#knowledge/'+shownStudy.id}>{english?'К маршруту':'Бағытқа оралу'}</a>}
    <details key={shownStudy?.id??lessonFromHash}>
      <summary>{english?'Вопрос и связи':'Сұрақ пен байланыстар'}</summary>
      {shownStudy&&<p>{shownStudy.title[language]}</p>}
      <KnowledgeReturns lang={language} paths={directKnowledge}/>
    </details>
 </aside>;
 const orientation=<FirstSteps lang={language} mode={mode} navigate={navigate} onSelectNode={openNode}
  hasWork={!!projectLinks?.length} expanded={view==='projects'}/>;
 const pocketLight=pocket&&view==='light';
 const projectCommands=<>
  {probeTool(view)&&limitedSlot&&<button type="button" className="btn secondary" data-v1-pin-project aria-pressed={inPath} disabled={!pathState||saveState!=='saved'||toolDraftDirty} onClick={()=>togglePortfolio(limitedSlot,view)}>
    {language==='ru'?(inPath?'Убрать из «Моего пути»':'Добавить в «Мой путь»'):(inPath?'«Менің жолымнан» алып тастау':'«Менің жолыма» қосу')}
  </button>}
  <button className="btn plain" disabled={toolDraftDirty} onClick={saveCopy}>{t.export}</button>
 </>;
 const planStart=<PlanStart key={'hint:'+(activeSlot??p?.id)} lang={language} empty={!count} addTable={()=>add('table')}/>;
 const objectList=p?.v===1&&plan&&<section className="rail-block">
  <div className="rail-title"><h2>{t.items}</h2><span>{count}</span></div>
  <ul className="objects">{objects.map(o=><li key={o.id}><button type="button" className="object" data-id={o.id} data-kind={o.kind} data-overlap={conflictIds.has(o.id)} aria-pressed={selected===o.id} onClick={()=>setSelected(o.id)}><span className={'swatch '+o.kind}/><span>{o.label}</span><small>{o.width} × {o.depth} {t.units}</small></button></li>)}</ul>
  <div className="add"><p>{t.add}</p><div>{kinds.map(kind=><button type="button" key={kind} className="btn secondary" data-add={kind} disabled={count>=MAX_ITEMS||kind==='rug'&&!rugs} onClick={()=>add(kind)}>+ {t[kind]}</button>)}</div></div>
  {!rugs&&<p role="alert" className="muted">{language==='ru'?'Слой ковров не читается. Он сохранён без изменений.':'Кілем қабатын оқу мүмкін болмады. Ол өзгеріссіз сақталды.'}</p>}
  {desktopWorkbench&&planStart}
  {count>0&&mode==='guided'&&<ol className="editor-steps">{guideMode.steps.map(step=><li key={step}>{step}</li>)}</ol>}
 </section>;

 if(view==='together')return <Suspense fallback={null}><TogetherScreen lang={language}/></Suspense>;
 if(view==='family')return <div className="v1-family-entry"><main ref={main} id="main" tabIndex={-1} className="v1-local">
   <V1FamilyViewer lang={language}/>
   <button className="btn secondary" type="button" onClick={()=>open('home')}>{language==='ru'?'Выйти из режима семьи':'Отбасы режимінен шығу'}</button>
  </main></div>;
 return <div className="app-frame v1-active" data-platform={platform} data-view={view} data-field-work={brief?'charyn':undefined} data-help-mode={mode} data-workbench={desktopWorkbench||undefined} data-desktop-document={desktopDocument||undefined} data-studio-surface={studioSurface||undefined} data-studio-frame={studioFrame||undefined} style={{'--bagyt-guide-dock':dockWidth+'px'} as CSSProperties}>
  <V1Shell platform={platform} section={section} lang={language} mode={mode} mainRef={main}
   workbench={studioFrame} navigate={navigate} onSelectNode={openNode} loadSearchProjects={shelf?loadSearchProjects:undefined} onFamily={()=>open('family')} {...(account.phase!=='off'?{account:account.user?.name??'',onAccount:()=>goHash('#account')}:{})}
   onSettings={()=>view==='learn'||view==='reading'||view==='cover'||view==='print'||isContestSection(view)||evidenceDirty?setPreferencesOpen(true):open('settings')} projects={projectLinks}
   onLearning={()=>goHash('#learn')} onStudio={()=>goHash('#studio')} onCommunity={()=>open('community')}>
  {studioChrome&&(view==='studio'||view==='lunar')&&<StudioChrome {...studioChrome}/>}
  {platform==='desktop'&&!studioFrame&&DesktopDocuments&&<DesktopDocuments lang={language} trashed={trashed}
   active={desktopDocument&&activeSlot&&p&&!readFailed&&saveState!=='local'?{slot:activeSlot,title:p.title}:undefined}
   blocked={switchBlocked||shelfBusy||evidenceDirty} failed={shelfFailed}
   open={slot=>void selectProject(slot)} projects={()=>open('projects')} workshop={()=>open('library')}/>}
   {returnLesson&&(view==='explore'||view==='reading'||view==='engineering'||view==='intelligence')&&<p className="v1-local"><button className="v1-btn" type="button" onClick={()=>chooseLesson(returnLesson)}>{english?'Вернуться в урок':'Сабаққа оралу'}</button></p>}
   {coverTrail&&(view==='explore'||view==='path'||view==='learn')&&<aside className="v1-local v1-cover-return" aria-label={english?'Связь с обложкой':'Мұқабамен байланыс'}>
     <a href="#create/cover" className="v1-btn" data-return-cover>{english?'Вернуться к моей обложке':'Өз мұқабама оралу'}</a>
     <p>{view==='path'?(english?'Если хочешь, запиши вопрос, который появился у тебя за рисунком. Ничего не добавляется автоматически.':'Қаласаң, сурет салғанда туындаған сұрағыңды жаз. Ештеңе автоматты түрде қосылмайды.'):(english?'Обложка ждёт в этой вкладке. Можно прочитать и вернуться к тому же рисунку.':'Мұқаба осы қойындыда тұр. Оқып, сол суретке қайта орала аласың.')}</p>
   </aside>}
  {compactStudioTrail?inlineStudyTrail:!lessonTrail&&<>
    {!studioFrame&&view!=='knowledge-notebook'&&shownStudy&&<StudyContext lang={language} path={shownStudy.id}/>}
    {!studioFrame&&canReturnStudy&&<KnowledgeReturns lang={language} paths={directKnowledge}/>}
  </>}
  {view==='home'?<>
   <LiveHome key={'home'+account.version} lang={language} platform={platform} onExplore={openNode} onContinue={continueLesson} resume={switchBlocked||shelfBusy?null:savedResume}
    pathResume={pathState?.journal?.length?{
      question:pathState.journal.some(entry=>entry.kind==='question'),interest:pathState.journal.some(entry=>entry.kind==='interest')
    }:null}>
   <KnowledgeHome lang={language}/>
   <details className="v1-local hl-projects"><summary>{english?'Другие способы начать и недавние проекты':'Басқа бастау жолдары және соңғы жобалар'}</summary>
    <Home lang={language} mode={mode} navigate={navigate} recent={projectLinks?.filter(item=>item.slot!==activeSlot)} onSelectNode={openNode} onStart={startV1} resume={savedResume} disabled={switchBlocked||shelfBusy}/></details>
   </LiveHome>
   </>:view==='shift'?<Suspense fallback={<p role="status">{t.loading}</p>}><ShiftView lang={language} route={activeHash.slice(1)}/></Suspense>
   :view==='knowledge'?<KnowledgeView lang={language} path={knowledgeRoute} onOpen={openStudyAction} {...(shelf?{onNotebook:openKnowledgeNotebook}:{})}/>:view==='learn'&&activeHash==='#learn/today'?<TodayPage key={'today'+account.version} locale={language}/>
   :view==='account'?<SchoolPage locale={language}/>
   :view==='learn'&&activeHash==='#learn'?<CourseCatalog key={'courses'+account.version} lang={language} page onContinue={continueLesson}/>
   :view==='learn'?<ToolScreen lang={language}><Suspense fallback={<p role="status">{t.loading}</p>}><Learning key={'lesson'+account.version} platform={platform} locale={language} lessonId={lessonFromHash} onLesson={chooseLesson} onPractice={practice}
    contextTrail={lessonTrail?inlineStudyTrail:undefined} fromStudy={lessonTrail?shownStudy?.id:undefined}
    formulaAvailable={canOpenFormula} onFormula={openFormula} openLabTrack={openLearningLab} readLabReport={learningLabReport}
    loadLearningExperiments={async lesson=>{const access=learningEvidenceSource(lesson);return access?listLearningExperiments(access):[];}}
    verifyLearningExperiment={async (lesson:string,choice:EvidenceChoice)=>{const access=learningEvidenceSource(lesson);return access?verifyLearningExperiment(access,choice):null;}}
    resumeAt={formulaVisit?.returning&&formulaVisit.lesson===lessonFromHash?formulaVisit.point:continued&&continued.lesson===lessonFromHash?continued.point:undefined}
    onStudio={({lab,context:lesson,tool})=>{
    setFormulaVisit(undefined);setReturnLesson(lesson);setLessonInstrument(tool?{lesson,tool}:undefined);
    if(lab==='engineering'&&lesson==='conveyor-motion'){
     if(currentWork==='spatial'&&sceneLessonSlot)open('spatial');else startSpatial(true,true);
    }else if(lab==='engineering')goHash('#studio/engineering');else if(lab==='intelligence'&&lesson==='logic-condition')goHash('#studio/intelligence');else startLab(lab);
   }} onContext={onGuideContext} evidence={practiceEvidence}/></Suspense></ToolScreen>
   :view==='cover'?null
   :view==='studio'?<section className="bagyt-studio studio-hub" aria-labelledby="studio-title">
    {platform==='desktop'&&<div className="wn-line"><Garland/></div>}
    <header className="studio-hub-head wn-night"><SnowField most={60}/>
     <div>
      <h1 id="studio-title">{english?'Лаборатории':'Зертханалар'}</h1>
      <p className="studio-hub-intro">{english?'Выбери лабораторию, проверь свою идею на модели и сохрани результат.':
       'Зертхана таңда, ойыңды модельде тексер де, нәтижесін сақта.'}</p>
     </div>
     <div className="studio-hub-actions">
      <button type="button" data-hub-action="projects" onClick={()=>open('projects')}>{english?'Мои проекты':'Менің жобаларым'}</button>
      <button type="button" data-hub-action="import" disabled={!shelf||labBlocked} onClick={e=>{
       importButton.current=e.currentTarget;attach.current?.click()
      }}>{english?'Импорт файла':'Файлды импорттау'}</button>
     </div>
    </header>
    {message&&<p className="studio-hub-status" role="status" data-hub-message>{message}</p>}
    {labBlocked&&<p className="studio-hub-status" data-hub-storage role="status">
     {saveState==='loading'||shelfBusy?st.opening:st.blocked}
    </p>}
    <div className="studio-hub-body">
     <ul className="studio-hub-labs" aria-label={english?'Лаборатории':'Зертханалар'}>
      <li data-hub-lab="space">
       <button type="button" data-hub-action="space" disabled={labBlocked} onClick={()=>startLab('space')}>
        <img src={spaceCover} alt="" width={600} height={400}/>
        <strong>{english?'Космос':'Ғарыш'}</strong>
        <span>{english?'Наблюдения Луны, сравнение и журнал':'Айды бақылау, салыстыру және журнал'}</span>
        <span className="studio-hub-open">{english?'Открыть':'Ашу'} <span aria-hidden="true">→</span></span>
       </button>
       <StudioHubFacts kind="astro-research" language={language} platform={platform}/>
       <a data-hub-learning="space" href={'#learn/'+labTracks.space.first}>{english?'Начать с урока':'Сабақтан бастау'}</a>
       {platform==='desktop'&&<div className="studio-hub-new">
        <button type="button" data-hub-action="new" disabled={!shelf||switchBlocked||shelfBusy} onClick={()=>startResearch('astro-research',true)}>{english?'Новый проект':'Жаңа жоба'}</button>
        <button type="button" data-hub-action="template" disabled={!canCreateDemo||demoLoading} aria-busy={demoLoading} onClick={()=>void startLibraryDemo()}>{english?'Учебный шаблон':'Оқу үлгісі'}</button>
       </div>}
      <SnowCap seed={17} size={.85}/></li>
      <li data-hub-lab="engineering"><button type="button" data-hub-action="engineering" disabled={labBlocked} onClick={()=>startLab('engineering')}>
       <img src={engineeringCover} alt="" width={600} height={400}/>
        <strong>{english?'Инженерия':'Инженерия'}</strong>
       <span>{english?'Свободная 3D-сцена, физика и управляющая логика':'Еркін 3D көрініс, физика және басқару логикасы'}</span>
        <span className="studio-hub-open">{english?'Открыть':'Ашу'} <span aria-hidden="true">→</span></span>
      </button><StudioHubFacts kind="spatial" language={language} platform={platform}/>
       <a data-hub-learning="engineering" href={'#learn/'+labTracks.engineering.first}>{english?'Начать с урока':'Сабақтан бастау'}</a>
       <div className="studio-hub-new">
        <button type="button" data-hub-action="engineering-empty" disabled={!shelf||labBlocked} onClick={()=>startSpatial()}>{english?'Пустой проект':'Бос жоба'}</button>
        <button type="button" data-hub-action="engineering-sample" disabled={!shelf||labBlocked} onClick={()=>startSpatial(true)}>{english?'Редактируемый пример':'Өңделетін үлгі'}</button>
        <button type="button" data-hub-action="engineering-legacy" onClick={()=>goHash('#studio/engineering')}>{english?'Учебные схемы':'Оқу сызбалары'}</button>
       </div><SnowCap seed={24} size={.85}/></li>
      <li data-hub-lab="intelligence"><button type="button" data-hub-action="intelligence" disabled={labBlocked} onClick={()=>startLab('intelligence')}>
       <img src={dataCover} alt="" width={600} height={400}/>
        <strong>{english?'Математика и данные':'Математика және деректер'}</strong>
       <span>{english?'Графики функций, эксперименты с данными':'Функция графиктері, деректермен тәжірибелер'}</span>
        <span className="studio-hub-open">{english?'Открыть':'Ашу'} <span aria-hidden="true">→</span></span>
      </button><StudioHubFacts kind="int-research" language={language} platform={platform}/>
       <a data-hub-learning="intelligence" href={'#learn/'+labTracks.intelligence.first}>{english?'Начать с урока':'Сабақтан бастау'}</a>
       <div className="studio-hub-new"><button type="button" data-hub-action="intelligence-legacy" onClick={()=>goHash('#studio/intelligence')}>{english?'Учебные алгоритмы':'Оқу алгоритмдері'}</button></div><SnowCap seed={33} size={.85}/></li>
     </ul>
     <aside aria-label={english?'Также в BAĞYT':'BAĞYT мүмкіндіктері'}>
      <section className="studio-hub-recent" aria-label={english?'Недавние работы Studio':'Соңғы Studio жұмыстары'}>
       <h2>{english?'Недавние работы':'Соңғы жұмыстар'}</h2>
       {shelfFailed?<p role="alert">{st.failed}</p>:entries===null?<p role="status">{st.opening}</p>:recentStudioProjects.length>0?
        <ul>{recentStudioProjects.map(row=><li key={row.slot}><button type="button" data-hub-recent onClick={row.open}>{row.title}</button></li>)}</ul>:
        <p>{english?'Здесь появятся твои сохранённые проекты Studio.':'Сақталған Studio жобалары осында көрсетіледі.'}</p>}
      </section>
      <button type="button" data-hub-action="trials" onClick={()=>open('home')}>{english?'Попробовать без проекта':'Жобасыз байқап көру'}</button>
      <button type="button" data-hub-action="geometry" disabled={!shelf||labBlocked} onClick={()=>startResearch('motion-lab')}>{english?'Проекции вектора · 2D':'Вектор проекциясы · 2D'}</button>
      <StudioHubFacts kind="motion-lab" language={language} platform={platform}/>
      <StudioManifestDiscovery language={language} platform={platform}/>
      <button type="button" data-hub-action="earth" onClick={()=>openNode('phenomenon:space-earth')}>{english?'Земля в Атласе':'Атластағы Жер'}</button>
      <button type="button" data-hub-action="tools" onClick={()=>open('library')}>{english?'Другие инструменты мастерской':'Шеберхананың басқа құралдары'}</button>
      {platform!=='desktop'&&<p>{english?'Здесь доступны модели и небольшие проекты. Полная мастерская есть в приложении для компьютера.':'Мұнда модельдер мен шағын жобалар бар. Толық шеберхана компьютерге арналған қолданбада бар.'}</p>}
     </aside>
    </div>
   </section>:isContestSection(view)?<ToolScreen key={view} lang={language}><Suspense fallback={<p role="status">{t.loading}</p>}><ContestRoute key={view} locale={language} section={view} onNavigate={open} onExplore={catalog=>openNode('catalog:'+catalog)} onGuideContext={onGuideContext} complexity={mode==='studio'?'advanced':'simple'} onOpenLesson={chooseLesson} directReading={activeHash==='#learn/reading'} studioChrome={studioChrome} onReadingDirty={setEvidenceDirty}/></Suspense></ToolScreen>
  :view==='explore'&&replaySlot&&saveState==='loading'?<p role="status">{t.loading}</p>
  :view==='explore'?<ToolScreen key="atlas" lang={language}><Suspense fallback={<p role="status">{language==='ru'?'Открываю Атлас…':'Атлас ашылып жатыр…'}</p>}><V1Atlas lang={language} mode={mode} mobile={pocket}
   videoPlayback={platform!=='desktop'}
   initialMoon={activeHash==='#atlas/moon'}
   onEarthPractice={returnLesson==='earth-layers'?recordEarthPractice:undefined}
   selected={atlasNode} freshEntry={freshEntry} earthLaunch={atlasNode===earthLaunchTopic?earthLaunch:undefined} onSelect={selectAtlas} onStart={startV1} disabled={switchBlocked||shelfBusy}
   onSpaceWorkshop={shelf?origin=>{
    if(!switchBlocked&&!shelfBusy&&(!evidenceDirty||window.confirm(nav.leave)))
     void selectProject(undefined,false,'lunar',undefined,setProjectExtension(blankProject('lunar'),SPACE_LAB_KEY,{...emptySpaceProject(),origin}));
   }:undefined}
   onEarthProject={shelf?report=>startV1('guide',fieldGuide(report.stops),undefined,report):undefined}
   onCharynProject={shelf?report=>startV1('guide',fieldGuide(report.stops),undefined,{record:report.record}):undefined}
   onFlagshipProject={shelf?(title,notes,replay)=>{
    const normalize=(value:string,max:number)=>value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uD800-\uDFFF]/gu,' ').slice(0,max).replace(/[\uD800-\uDBFF]$/u,'').trim();
    const name=normalize(title.replace(/[\t\r\n]/gu,' '),88)||(language==='ru'?'Исследование космоса':'Ғарышты зерттеу');
    const author=normalize(notes,1200);
    if(!author)return;
    startV1('guide', fieldGuide([{title:name,ru:language==='ru'?author:'',kk:language==='kk'?author:''}]),undefined,{observatory:{title:name,replay}});
   }:undefined}
   flagshipReplay={savedObservatory&&activeSlot&&activeSlot===replaySlot&&atlasNode==='interest:space'?{initial:savedObservatory,back:()=>open('guide')}:undefined}
   charynReplay={savedCharyn&&activeSlot&&activeSlot===replaySlot&&atlasNode==='phenomenon:evidence-charyn'?{record:savedCharyn,back:()=>open('guide')}:undefined}
   replay={savedEarth&&activeSlot&&activeSlot===replaySlot&&atlasNode==='phenomenon:space-earth'?{state:savedEarth,evidence:savedComparison,back:()=>open('guide')}:undefined}
   onProbe={(tool,depth)=><Suspense key={tool+(tool==='guide'?(atlasSource??''):':'+(lightDepth??'default'))} fallback={<p role="status">{language==='ru'?'Готовлю пробу…':'Сынама дайындалып жатыр…'}</p>}><V1Probe lang={language} mode={depth} tool={tool} lightDepth={tool==='light'?lightDepth:undefined} context={tool==='guide'?atlasSource:undefined} sourceImage={sourceImage} disabled={switchBlocked||shelfBusy} onContinue={(seed,ack)=>startV1(tool,seed,ack)}/></Suspense>}/></Suspense>{shelfFailed&&<p role="alert">{st.failed}</p>}</ToolScreen>
  :view==='library'?<section className="v1-local v1-workshop" aria-labelledby="workshop-title">
    <header className="workshop-opener">
     <div>
      <h1 id="workshop-title">{english?'Мастерская':'Шеберхана'}</h1>
      <div className="workshop-actions">
       <a href="#create/cover" className="v1-btn v1-primary" data-workshop-cover>{english?'Сделать обложку':'Мұқаба жасау'}</a>
       <button type="button" className="workshop-text-action" onClick={()=>navigate('projects')}>{english?'Мои работы':'Менің жобаларым'}</button>
      </div>
      <p className="workshop-deck">{english?'Обложка, сцена, аудиогид или план. Работу можно сохранить на этом устройстве.':'Мұқаба, сахна, аудиогид немесе жоспар. Жұмысыңды осы құрылғыда сақтай аласың.'}</p>
     </div>
     <WorkshopSpecimen lang={language}/>
    </header>
    {shelfFailed&&<p role="alert">{st.failed}</p>}
    <h2 id="workshop-choices">{english?'Какую работу сделать?':'Қандай жұмыс жасайсың?'}</h2>
    <ul className="v1-tool-list" aria-labelledby="workshop-choices">{workshopTools.map(tool=>{
     const resumes=savedResume&&currentWork===(tool==='plan'?'workshop':tool);
     if(tool==='lunar')return <li key={tool} data-lunar-entry><div className="v1-tool-intro"><h2>{nav.lunar}</h2>
      <p>{language==='ru'?'Сравни наблюдения в условной учебной модели. Начни с отдельного примера или открой пустую работу.':'Шартты оқу моделіндегі бақылауларды салыстыр. Бөлек үлгіден баста немесе бос жоба аш.'}</p></div>
      <div className="v1-tool-actions">{resumes&&<button type="button" className="v1-btn v1-primary" onClick={savedResume.open}>{language==='ru'?'Продолжить работу':'Жұмысты жалғастыру'}</button>}
       <button type="button" className="v1-btn" data-v1-start-tool="lunar" disabled={!shelf||switchBlocked||shelfBusy} onClick={()=>startWorkshop(tool)}>{language==='ru'?'Новая сборка':'Жаңа құрастырылым'}</button>
       <button type="button" className={resumes?'v1-btn':'v1-btn v1-primary'} data-v1-space-demo aria-busy={demoLoading}
        disabled={!canCreateDemo||demoLoading} onClick={()=>void startLibraryDemo()}>
        {language==='ru'?'Открыть демопроект':'Деможобаны ашу'}</button></div></li>;
     return <li key={tool}><div className="v1-tool-intro"><h2>{toolLabel(tool)}</h2><p>{v1Node('tool:'+tool,language)?.detail}</p><button className="v1-tool-context" type="button" onClick={()=>openNode('tool:'+tool)}>{language==='ru'?'Где пригодится':'Қайда қажет болады'} <span aria-hidden="true">→</span></button></div>
      <div className="v1-tool-actions">{resumes&&<button className="v1-btn v1-primary" type="button" onClick={savedResume.open}>{language==='ru'?'Продолжить работу':'Жұмысты жалғастыру'}</button>}
       <button type="button" className={resumes?'v1-btn':'v1-btn v1-primary'} data-v1-start-tool={tool} disabled={switchBlocked||shelfBusy} onClick={()=>startV1(tool)}>{language==='ru'?'Создать с нуля':'Жаңадан жасау'}</button></div></li>;
    })}</ul>
    <div className="workshop-further">
      <h2>{english?'Проверить, как что-то работает':'Бір нәрсенің қалай жұмыс істейтінін тексеру'}</h2>
      <button className="v1-btn" type="button" data-workshop-spatial onClick={()=>startLab('engineering')}>{english?'Создать инженерную 3D-сцену':'Инженерлік 3D көрініс құру'}</button>
      <a className="v1-btn" href="#engineering">{english?'Собрать учебную цепь или механизм':'Оқу тізбегін немесе механизмді құру'}</a>
      <a className="v1-btn" href="#intelligence">{english?'Проверить правило на данных':'Ережені деректермен тексеру'}</a>
      <button className="v1-btn" type="button" onClick={()=>goHash('#studio')}>{english?'Все лаборатории':'Барлық зертхана'}</button>
    </div>
  </section>:view==='path'?<V1Path lang={language} mode={mode} failed={shelfFailed} jump={pathJump} state={visiblePath} entries={entries} orientation={orientation} setDirty={setEvidenceDirty} saveNote={(note,base)=>updatePath(value=>changePathNote(value,note,base))}
    saveEntry={(base,next)=>updatePath(value=>changePathEntry(value,base,next))} open={slot=>void selectProject(slot)} projects={()=>open('projects')} family={()=>open('family')}/>
  :differentWork&&requestedWork?<section className="rail-block project-shelf" aria-labelledby="start-work" aria-busy={shelfBusy}>
   <h1 id="start-work">{view==='evidence'?nav.evidence:workTitle(requestedWork)}</h1>
   <p>{language==='ru'?'Открой подходящий проект или начни отдельную работу.':'Сәйкес жобаны аш немесе бөлек жұмыс баста.'}
    {saveState!=='local'&&<> {language==='ru'?'Сейчас открыт:':'Қазір ашық жоба:'} <strong>{p?.title}</strong></>}
   </p>
   <div className="new-work-options">
    {shelf&&(probeTool(requestedWork)||requestedWork==='workshop'||requestedWork==='lunar'||isStudioKind(requestedWork))&&<button className="btn solid" type="button" data-start-work={requestedWork} disabled={shelfBusy||switchBlocked} onClick={()=>requestedWork==='spatial'?startSpatial():isStudioKind(requestedWork)?startResearch(requestedWork,true):startWorkshop(requestedWork==='workshop'?'plan':requestedWork)}>{launchLabel}</button>}
    {shelf&&<a className="btn secondary" href="#projects">{st.name}</a>}
    {saveState!=='local'&&<a className="btn plain" href={'#'+urlHash(retainedView(currentWork))}>{currentToolLabel}</a>}
   </div>
   {switchBlocked&&<p role="status">{st.blocked}</p>}
   {shelfFailed&&<p role="alert">{st.failed}</p>}
  </section>:isStudioKind(view)?<ToolScreen key={view+':'+(activeSlot??'local')+':'+(p?.id??'')} lang={language}>
   {p?<Suspense fallback={<p role="status">{t.loading}</p>}>{studioModules[view].render({
    initial:p.extensions?.[studioModules[view].manifest.documentKey],slot:activeSlot??p.id,language,
    ...(view==='knowledge-notebook'&&p.id===notebookFocus?.project?{entryTab:notebookFocus.activity}:{}),
    ...(view==='int-research'&&(returnLesson==='sample-variation'||p.id===formulaVisit?.documentId&&formulaVisit.tool==='study')?{entryTab:'study'}:{}),
    complexity:mode==='studio'?'advanced':'simple',title:p.title,chrome:studioChrome,
    saveStatus:shownSave==='storeConflict'?conflictText[language]:readFailed?t.readError:t[shownSave],
    saveBusy:saveState==='saving'||saveState==='loading'||readFailed,save:saveWorkspace,setDirty:setEvidenceDirty,
    newProject:()=>view==='spatial'?startSpatial():startResearch(view,true),openProjects:()=>open('projects'),settings:()=>setPreferencesOpen(true),
    sample:()=>view==='spatial'?startSpatial(true):startResearch(view,true),
    openLegacy:()=>view==='astro-research'?openNode('interest:space'):
     view==='knowledge-notebook'?goHash(shownStudy?'#knowledge/'+shownStudy.id:'#knowledge'):
      goHash(view==='int-research'?'#studio/intelligence':'#studio/engineering'),
    lesson:returnLesson?()=>{
     if(formulaVisit?.documentId===p.id&&formulaVisit.lesson===returnLesson)setFormulaVisit({...formulaVisit,returning:true});
     chooseLesson(returnLesson);
    }:view==='astro-research'?()=>chooseLesson('moon-phases'):undefined,onContext:onGuideContext,
    openLesson:chooseLesson,...(lessonInstrument&&lessonInstrument.lesson===returnLesson?{entryTool:lessonInstrument.tool}:{}),
    ...(view==='astro-research'&&p.id===formulaVisit?.documentId&&formulaVisit.tool==='photometry'?{entryTool:'photometry' as const}:{}),
    rename,saveAs:copyWorkspace,onExport:exportWorkspace,onExportCommitted:()=>encodeProject(p),onImport:()=>setTransfer({document:null}),
   })}</Suspense>:<p role="status">{t.loading}</p>}
  </ToolScreen>:view==='lunar'&&!p?<p role="status">{t.loading}</p>
  :view==='lunar'&&p?<ToolScreen key={activeSlot??p.id} lang={language}>
   <section className="own-tool-bar" aria-label={t.project}>
    <details className="tool-file" key={activeSlot??p.id}><summary><strong>{p.title}</strong></summary>
     <ProjectTitle key={'lunar:'+p.id} slot={activeSlot??p.id} tool="lunar" lang={language} title={p.title} label={t.project} action={t.titleApply} setDirty={setTitleDirty} onApply={rename}/>
    </details><button className="btn plain" type="button" data-space-json-export disabled={toolDraftDirty||saveState!=='saved'} onClick={showSpaceCopy}>
      {language==='ru'?'Копия JSON':'JSON көшірмесі'}</button>
    {platform==='web'&&<button className="btn plain" type="button" disabled={toolDraftDirty||saveState!=='saved'} onClick={saveCopy}>{t.export}</button>}
   </section>
   <p className="save-note" role="status" data-save={shownSave}><span aria-hidden="true">●</span> {readFailed?t.readError:shownSave==='storeConflict'?
     (language==='ru'?'Сохранена другая версия. Правки в этой вкладке не записаны.':'Басқа нұсқа сақталған. Осы қойындыдағы өзгерістер сақталмады.'):t[shownSave]}</p>
   {!!message&&<p role="status">{message}</p>}
   {shelfFailed&&<p role="alert">{st.failed}</p>}
   <Suspense fallback={<p role="status">{t.loading}</p>}><SpaceStudio lang={language} platform={platform} complexity={mode==='studio'?'advanced':'simple'} onComplexity={next=>setMode(next==='advanced'?'studio':'guided')} artifact={p.extensions?.[SPACE_LAB_KEY]} journal={readSpaceJournal(p)} save={saveLunar} saving={saveState==='saving'||saveState==='loading'} setDirty={setEvidenceDirty}
     recover={!readFailed&&(saveState==='storeConflict'||saveState==='error')?recoverLunar:undefined}
     demo={p.extensions?.['space-demo-v1']===true} onCreateDemo={shelf?createDemoCopy:undefined}
     onOrigin={origin=>{if(!switchBlocked&&(!evidenceDirty||window.confirm(nav.leave)))openNode(origin==='earth'?'phenomenon:space-earth':'interest:space');}}/></Suspense>
  </ToolScreen>:view==='preserved'?<section className="rail-block project-shelf">
   <h1>{p?.title??preservedLabel}</h1>
   {p?.v===2&&p.extensions&&studioDocumentIssue(p.extensions,language)}
   <p>{language==='ru'?'Эта работа открыта для просмотра. Чтобы не повредить её формат, редактор не меняет данные.':'Бұл жұмыс қарау үшін ашылды. Пішімін бұзбау үшін редактор деректерді өзгертпейді.'}</p>
   <button className="btn solid" type="button" disabled={!p||readFailed} onClick={saveCopy}>{t.export}</button>
  </section>:view==='settings'?<><WebSettings lang={language} mode={mode} modeStored={modeStored} setLanguage={changeLanguage} setMode={setMode} shelf={!!shelf} orientation={orientation} extras={platform==='web'?settingsExtra?.(language):undefined}/>{platform==='desktop'&&settingsExtra?<div className="web-settings">{settingsExtra(language)}</div>:platform==='web'?null:settingsExtra?.(language)}</>:view==='projects'?<V1Projects lang={language} mode={mode} entries={entries} pins={pathState?.pins??[]} activeSlot={activeSlot} busy={shelfBusy} blocked={switchBlocked} failed={shelfFailed}
   orientation={orientation}
   trashed={trashed} onMove={shelf?.localTrash?moveProject:undefined}
   tools={workshopTools.map(id=>({id,label:toolLabel(id)}))} onCreate={startWorkshop} onOpen={slot=>void selectProject(slot)} onDuplicate={(slot,revision)=>void duplicateProject(slot,revision)} onHistory={previousVersions} onImport={()=>attach.current?.click()}
   onPaste={()=>setTransfer({document:null})} onRetry={()=>setShelfRefresh(n=>n+1)}
   creation={<>
    <button type="button" data-projects-new-spatial disabled={!shelf||switchBlocked||shelfBusy} onClick={()=>startSpatial()}>{english?'Инженерная сцена':'Инженерлік көрініс'}</button>
    <button type="button" data-projects-new-notebook disabled={!shelf||switchBlocked||shelfBusy}
     onClick={()=>startResearch('knowledge-notebook',true)}>{english?'Рабочая тетрадь':'Жұмыс дәптері'}</button>
    <a href="#create/cover" data-projects-try-cover>{english?'Сделать обложку':'Мұқаба жасау'}</a>
   </>}>
   {switchBlocked&&saveState!=='loading'&&<p role="status">{canFork?forkHint:st.blocked} <a href={'#'+urlHash(retainedView(currentWork))}>{currentToolLabel}</a></p>}
   {shelf&&entries&&!trashed.some(row=>row.slot===originalSlot)&&<LegacyDrafts slot={originalSlot} lang={language}
     disabled={switchBlocked||shelfBusy} label={toolLabel} occupied={entries.some(row=>row.slot===originalSlot)}
     onOpen={draft=>void selectProject(entries.some(row=>row.slot===originalSlot)?undefined:originalSlot,false,
       draft.tool==='plan'?'workshop':draft.tool,draft)}/>}
   {canFork&&<button className="btn solid" type="button" data-fork-project disabled={shelfBusy} onClick={()=>void selectProject(undefined,true)}>{forkLabel}</button>}
  </V1Projects>:view==='evidence'?<>
   {p?<Explore lang={language} view={view} mode={mode} open={open} savedArtifact={artifact} saveArtifact={saveEvidence} setDirty={setEvidenceDirty}/>:<p className="loading">{t.loading}</p>}
   {view==='evidence'&&<p className="save-note" role="status" data-save={shownSave}><span aria-hidden="true">●</span> {readFailed?t.readError:shownSave==='storeConflict'?conflictText[language]:t[shownSave]}</p>}
  </>:Studio?<>
   {p?<Suspense fallback={<p role="status">{t.loading}</p>}>
    <section className="own-tool-bar" aria-label={t.project}>
     <details className="tool-file" key={activeSlot??p.id}>
      <summary>{pocketLight&&<span className="tool-file-actions">{language==='ru'?'Действия':'Әрекеттер'}</span>}<strong>{p.title}</strong></summary>
      <ProjectTitle key={view} slot={activeSlot??p.id} tool={view} lang={language} title={p.title} label={t.project} action={t.titleApply} setDirty={setTitleDirty} onApply={rename}/>
      {pocketLight&&<div className="project-actions">{projectCommands}</div>}
     </details>
     {!pocketLight&&projectCommands}
    </section>
    <p className="save-note" role="status" data-save={shownSave}><span aria-hidden="true">●</span> {readFailed?t.readError:shownSave==='storeConflict'?conflictText[language]:t[shownSave]}</p>
    {view==='guide'&&savedObservatory&&activeSlot&&<aside className="tool-field" data-flagship-source>
     <p>{language==='ru'?'Запись хранит выбранные приборы и условия наблюдения. Здесь можно дополнить её своим объяснением.':'Жазбада таңдалған құралдар мен бақылау жағдайлары сақталған. Мұнда өз түсіндірмеңді қоса аласың.'}</p>
     <button type="button" className="btn secondary" data-flagship-reopen disabled={switchBlocked||toolDraftDirty||shelfBusy}
      onClick={()=>{if(openNode('interest:space'))setReplaySlot(activeSlot);}}>{language==='ru'?'Повторить сохранённое наблюдение':'Сақталған бақылауды қайталау'}</button>
    </aside>}
    {view==='guide'&&savedEarth&&activeSlot&&<aside className="tool-field" data-earth-source>
     <p>{language==='ru'?'Расскажи близким своими словами: что показала модель, а что нужно проверить в реальности?':'Жақындарыңа өз сөзіңмен айтып бер: модель нені көрсетті, ал нені іс жүзінде тексеру керек?'}</p>
     <button type="button" className="btn secondary" data-earth-reopen disabled={switchBlocked||toolDraftDirty||shelfBusy}
      onClick={()=>{if(openNode('phenomenon:space-earth'))setReplaySlot(activeSlot);}}>{language==='ru'?'Открыть сохранённый вид модели':'Модельдің сақталған көрінісін ашу'}</button>
    </aside>}
    {brief&&<aside className="tool-field" aria-label={brief.title}>
     <p>{savedCharyn?(language==='ru'?'Проверь текст для гостей. Где ты опираешься на документ, а где описываешь снимок своими словами?':'Мәтінді қонақтарға оқып көр. Қай тұста құжатқа сүйендің, қай тұста суретті өз сөзіңмен сипаттадың?'):brief.question}</p>
     {savedCharyn&&activeSlot&&<button type="button" className="btn secondary" data-charyn-reopen disabled={switchBlocked||toolDraftDirty||shelfBusy}
      onClick={()=>{if(openNode('phenomenon:evidence-charyn'))setReplaySlot(activeSlot)}}>{language==='ru'?'Сверить с источниками':'Дереккөздермен салыстыру'}</button>}
     <details><summary>{brief.title}</summary>
      {sourceImage&&<img src={sourceImage} width="1280" height="960" alt={brief.alt}/>}<p>{brief.credit}{' '}
      <a href={brief.attributionUrl} target="_blank" rel="noreferrer noopener">Wikimedia Commons</a>{' · '}
      <a href={brief.licenseUrl} target="_blank" rel="noreferrer noopener">CC BY 2.0</a>.</p>
     </details>
    </aside>}
    {view==='print'&&<div className="cover-project-links">
     <button className="v1-btn" type="button" onClick={()=>{setPrintLessonSlot(activeSlot);chooseLesson('cover-contrast');}}>{english?'Урок о контрасте':'Контраст туралы сабақ'}</button>
     {canFork&&<button type="button" className="v1-btn" onClick={()=>void selectProject(undefined,true)}>{forkLabel}</button>}
    </div>}
    <ToolScreen key={view} lang={language}>
     <Studio key={activeSlot??p.id} draftSlot={activeSlot??p.id} lang={language} mode={mode} artifact={p.extensions?.[workKey]} save={(value:unknown,ack?:()=>void)=>view==='print'&&(!isPrint(value)||switchBlocked)?false:saveArtifact(workKey,value,ack)} setDirty={setEvidenceDirty} {...(view==='print'?{allowDownload:platform==='web',saving:saveState==='saving'}:{})} {...((view==='light'||view==='nature')&&pocket?{mobile:true}:{})} {...(view==='guide'&&(brief||savedEarth||savedObservatory)?{hasBrief:true}:{})}/>
    </ToolScreen>
    {probeTool(view)&&limitedSlot&&<V1Family key={limitedSlot} lang={language} projectId={limitedSlot} tool={view}
     guide={p.extensions?.['audio-guide-v1']} saved={!readFailed&&saveState==='saved'&&!toolDraftDirty&&p.extensions?.[workKey]!==undefined}/>}
   </Suspense>:<p className="loading">{t.loading}</p>}
  </>:<>
   <section className="heading v1-plan-heading"><div><h1>{p?.title??toolLabel('plan')}</h1>{!desktopWorkbench&&<p className="sub">{language==='ru'?'Расставь предметы и проверь проход.':'Нысандарды қойып, өтетін жолды тексер.'}</p>}</div></section>
   {p?.v===1 && history ? <>
    <section className="project-bar" aria-label={t.project}>
     {compact&&<button type="button" className="btn secondary compact-tools" aria-expanded={showTools} onClick={()=>setShowTools(v=>!v)}>{toolsLabel}</button>}
     <ProjectTitle key={activeSlot??p.id} slot={activeSlot??p.id} tool="plan" lang={language} title={p.title} label={t.project} action={planLabel('titleApply')} hidden={!toolsVisible} reveal={()=>setShowTools(true)} setDirty={setTitleDirty} onApply={rename}/>
     <div className="project-actions"><button className="btn secondary" onClick={undo} disabled={!history.before.length}>{planLabel('undo')}</button><button className="btn secondary" onClick={redo} disabled={!history.after.length}>{planLabel('redo')}</button><button ref={importButton} hidden={!toolsVisible} disabled={toolDraftDirty} className="btn secondary" onClick={()=>attach.current?.click()}>{planLabel('import')}</button><button className="btn solid" hidden={!toolsVisible} disabled={toolDraftDirty} onClick={saveCopy}>{planLabel('export')}</button></div>
    </section>
    <p className="save-note" role="status" data-save={shownSave}><span aria-hidden="true">●</span> {readFailed?t.readError:shownSave==='storeConflict'?conflictText[language]:t[shownSave]}</p>
    {pair&&<PlanConflict lang={language} plan={p} pair={pair}/>}
    <PlanLayout lang={language} mode={mode} outline={objectList} undo={undo} redo={redo}
     selection={item&&!readFailed&&!shelfBusy?{
      label:item.label,x:item.x,y:item.y,copy:count<MAX_ITEMS?()=>add(item.kind,item):undefined,nudge:(dx,dy)=>nudge(item,dx,dy),
      center:()=>move(item.id,Math.floor((p.room.width-item.width)/2),Math.floor((p.room.depth-item.depth)/2)),
      alignAisle:item.kind!=='rug'&&p.room.width>=item.width+120?()=>move(item.id,p.room.width-item.width-120,item.y):undefined
     }:undefined}>
     <section className="board" aria-labelledby="plan-heading"><div className="board-head"><div><p className="kicker">{t.module}</p><h2 id="plan-heading">{t.plan}</h2></div><div className="measurement"><span>{t.room}</span><b>{p.room.width} × {p.room.depth} {t.units}</b></div></div>
      {(!desktopWorkbench&&(pocket||compact))&&<div className="v1-plan-fast" aria-label={t.add} role="group">{kinds.slice(0,2).map(kind=><button className="btn secondary" type="button" key={kind} onClick={()=>add(kind)} disabled={count>=256}>+ {t[kind]}</button>)}</div>}
      {!desktopWorkbench&&planStart}
      <PlanCanvas key={activeSlot??p.id} project={p} selected={item?.id??null} onSelect={setSelected} onMove={move} overlaps={stats?.overlaps} label={t.canvas} route={route.route} language={language} {...(desktopWorkbench?{desktopCamera:language}:{})}/>
      <div className="readouts" aria-live="polite"><div><span>{t.aisle}</span><strong data-passage={stats?.rightPassage}>{stats===undefined?t.analyzing:stats===null?t.noAnalysis:stats.rightPassage+' '+t.units}</strong></div>{stats&&<div className="summary-checks" data-pass={stats.rightPassage>=120} data-overlaps={stats.overlaps.length>0}><span>{stats.rightPassage>=120?t.have:t.need}</span><span>{stats.overlaps.length?t.conflict:t.clear}</span></div>}</div>
      <RouteLab lang={language} mode={mode} state={route} onToggle={setRouteOpen}/>
     </section>
     <aside className="rail" aria-label={t.inspect}>
      {!desktopWorkbench&&objectList}
      {message&&<div className="foot plan-notice"><p role="status">{message}</p></div>}
      <PlanRoom key={activeSlot??p.id} draftSlot={activeSlot??p.id} setDirty={setEvidenceDirty} lang={language} width={p.room.width} depth={p.room.depth} onApply={(width,depth,ack)=>edit({type:'room',width,depth},ack)}/>
      <section className="rail-block" aria-labelledby="inspect-heading"><div className="rail-title"><h2 id="inspect-heading">{t.inspect}</h2></div>{item?<><p className="selected-name">{item.label}</p>
       {mode==='guided'&&<div className="nudge" aria-label={guideMode.nudge} role="group">{([[-10,0],[10,0],[0,-10],[0,10]] as const).map(([dx,dy],i)=><button className="btn secondary" type="button" key={i} onClick={()=>nudge(item,dx,dy)}>{guideMode.directions[i]}</button>)}</div>}
       {item.kind==='rug'&&<p className="muted" data-plan-cover>{language==='ru'
        ?'Это плоский ковёр. На нём можно поставить стол или пройти. Выбери ковёр в списке, если его не видно.'
        :'Бұл жұқа кілем. Үстіне үстел қоюға да, үстімен жүруге де болады. Көрінбесе, кілемді тізімнен таңда.'}</p>}
       <details className="precision" open={mode!=='guided'} key={mode}>
        <summary>{language==='ru'?'Координаты и размеры':'Координаттар мен өлшемдер'}</summary>
        <PlanGeometry lang={language} plan={p} item={item} edit={edit}/>
       </details>
       <div className="inspect-actions">
        <button type="button" className="btn secondary" data-action="rotate" disabled={item.width===item.depth} onClick={()=>edit({type:'rotate',id:item.id})}>{t.rotate}</button>
        {!desktopWorkbench&&<button type="button" className="btn secondary" data-selection-copy disabled={count>=MAX_ITEMS||readFailed||shelfBusy} onClick={()=>add(item.kind,item)}>{language==='ru'?'Копия':'Көшірме'}</button>}
        <button type="button" className="btn plain" data-action="remove" onClick={()=>edit({type:'remove',id:item.id})}>{t.remove}</button>
       </div></>:<p className="muted">{t.empty}</p>}</section>
      {mode==='studio'&&stats&&<section className="rail-block"><p className="kicker">{guideMode.pairs}</p><p><strong>{stats.overlaps.length}</strong></p></section>}
      <details className="guide"><summary>{t.guide}</summary><p>{t.guideBody}</p><p>{t.start}</p></details>
      {isKnownArtifact(artifact) && <section className="rail-block evidence-card"><p className="kicker">{artifact.confirmed?nav.confirmed:nav.draft}</p><h2>{nav.history}</h2><p>{artifact.text}</p></section>}
     </aside>
    </PlanLayout>
    {limitedSlot&&<section className="v1-plan-results"><button type="button" className="v1-btn" data-v1-pin-project aria-pressed={inPath} disabled={!pathState||saveState!=='saved'||toolDraftDirty} onClick={()=>togglePortfolio(limitedSlot,'plan')}>
      {language==='ru'?(inPath?'Убрать из «Моего пути»':'Добавить в «Мой путь»'):(inPath?'«Менің жолымнан» алып тастау':'«Менің жолыма» қосу')}</button>
      <V1Family key={limitedSlot} lang={language} projectId={limitedSlot} tool="plan" saved={!readFailed&&saveState==='saved'&&!toolDraftDirty&&count>0&&!!rugs}/></section>}
   </>:<p className="loading">{t.loading}</p>}
   </>}
   {(view==='cover'||(coverTrail&&(view==='explore'||view==='path'||view==='learn')))&&
    <div hidden={view!=='cover'}><Suspense fallback={<p role="status">{t.loading}</p>}>
     <CoverPlay active={view==='cover'} initialSwap={activeHash==='#create/cover/swapped'} lang={language} allowDownload={platform==='web'} onVisit={visitFromCover}
      onSave={shelf?saveCoverProject:undefined} untitledName={nav.print} blocked={switchBlocked||shelfBusy} busy={shelfBusy} failed={shelfFailed}/>
    </Suspense></div>}
   {!studioFrame&&!(plan&&view==='workshop'&&!differentWork)&&<footer className="foot"><p aria-live="polite">{message}</p></footer>}
  </V1Shell>
  <Suspense fallback={null}><SharedGuide
   {...(requestedWork&&!differentWork&&p?{project:p.title,projectId:p.id,selected:view==='workshop'?item?.label:undefined}:view==='explore'?{selected:v1Node(atlasNode,language)?.title,taskId:atlasNode}:view==='knowledge'&&study?{selected:study.title[language],taskId:study.theory,goal:study.summary[language]}:{})}
   {...(context?.route===view&&(!isStudioKind(view)||p&&!differentWork&&context.detail.localSlot===(activeSlot??p.id))?context.detail:{})}
   locale={language} client={platform} hasShelf={!!shelf} ai={guideAi}
   section={view==='learn'?'lesson':view==='explore'||view==='knowledge'?'atlas':view} surface={studioSurface?'studio':platform==='mobile'?'mobile':desktopDocument?'document':'web'} onDockChange={setDockWidth}/></Suspense>
  {preferencesOpen&&<PreferencesDialog lang={language} mode={mode} modeStored={modeStored} setLanguage={changeLanguage} setMode={setMode} onClose={()=>setPreferencesOpen(false)}>{platform==='desktop'?settingsExtra?.(language):null}</PreferencesDialog>}
  <input ref={attach} hidden type="file" accept=".json,application/json" onChange={importFile}/>
  {transfer&&<ProjectTransfer lang={language} document={transfer.document} close={()=>setTransfer(null)} onImport={project=>{
    ++fileRead.current;setTransfer(null);setMessage('');setPasteImport(true);setPending(project);
  }}/>}
  <dialog ref={modal} className="modal" aria-labelledby="workspace-import-title" onCancel={closeImport}>
   <h2 id="workspace-import-title">{separateImport?separateImportLabel:t.replace}</h2>
   <p>{separateImport?forkHint:t.replaceBody}</p>
   {pending&&view==='studio'&&<section data-hub-import-preview>
    <p><strong>{pending.title}</strong></p>
    {isStudioKind(importKind)?<StudioHubFacts kind={importKind} language={language} platform={platform} open/>:
     importKind==='preserved'?<p data-hub-import-readonly>{english?'Формат нельзя редактировать в этом клиенте. Отдельная работа доступна для просмотра и экспорта без изменения данных.':
      'Бұл пішімді осы клиентте өңдеу мүмкін емес. Бөлек жұмысты деректерін өзгертпей қарауға және экспорттауға болады.'}</p>:null}
   </section>}
   <div><button autoFocus className="btn secondary" onClick={closeImport}>{t.cancel}</button>
    <button className="btn solid" data-action="accept-import" disabled={separateImport&&!shelf} onClick={replace}>{separateImport?separateImportLabel:t.open}</button></div>
  </dialog>
 </div>;
}
