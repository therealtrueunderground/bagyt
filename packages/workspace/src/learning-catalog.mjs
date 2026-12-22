import {subjectPackages} from './learning-breadth.mjs';
import {currentVariants,distanceVariants,engineering,engineeringLessonHints,moreCircuitTasks,moreMotionTasks,moreSensorTasks} from './engineering-lessons.mjs';
import photometry from './learning-photometry.json' with {type:'json'};
import statistics from "./learning-statistics.json" with {type:"json"};
import history from './learning-history.json' with {type:'json'};
import sky from './learning-sky.json' with {type:'json'};
import programming from './learning-programming.json' with {type:'json'};
import {attachCourses,createCourseIndex} from "./learning-course-schema.mjs";
import { message as T } from './learning-model.mjs';
import { stationModule } from './station-lessons.mjs';
import { programmingModules } from './lessons-programming.mjs';
import { readingModules, writingModules } from './lessons-reading.mjs';
import { cityModules, dataModules, moneyModules, waterModules } from './lessons-numbers.mjs';
import { designModules, historyModules, lightModules, moonModules, seasonModules } from './lessons-seeing.mjs';
export {nasaSpotlite} from './learning-material-registry.mjs';

import {lessonProvenance,linkedLessonSource as source} from './learning-provenance.mjs';
const option = (id, ru, kk) => ({ id, label: T(ru, kk) });
const scale = {
  id:'station-scale', dataset:{origin:'classroom'}, title:T('Масштаб и площадь панели','Масштаб және панель ауданы'),
  why:T('Размеры модели удобны на столе. Но для выбора места под панель важна её реальная площадь в модели задачи.', 'Үстелдегі модель шағын болады. Бірақ панельге орын таңдағанда есептегі нақты аудан маңызды.'),
  theory:[T('Масштаб 1:20 означает: каждому сантиметру на макете соответствуют 20 сантиметров в выбранном масштабе задачи. Увеличивай обе стороны прямоугольника, прежде чем вычислять площадь.', '1:20 масштабы макеттегі әр сантиметр есептегі 20 сантиметрге сәйкес екенін білдіреді. Ауданды есептемей тұрып тік төртбұрыштың екі қабырғасын да үлкейт.'),T('Пример: квадрат со стороной 2 см на макете соответствует квадрату 40 × 40 см. Площадь 1600 см², то есть 0,16 м². Это геометрическая модель, не расчёт мощности.', 'Мысал: макеттегі қабырғасы 2 см шаршы 40 × 40 см шаршыға сәйкес. Ауданы 1600 см², яғни 0,16 м². Бұл геометриялық модель, қуат есебі емес.')],
  sources:[], studio:{lab:'space',context:'station-scale'},
  tasks:[{id:'area',kind:'numeric', expected:0.48,tolerance:0.005,quantity:'area',prompt:T('Макет панели 6 × 2 см, масштаб 1:20. Найди площадь в м² или см².', 'Панель макеті 6 × 2 см, масштабы 1:20. Ауданды м² немесе см² түрінде тап.'),hint:T('Переведи каждую сторону в метры, затем перемножь.', 'Әр қабырғаны метрге айналдыр, содан соң көбейт.'),explanation:T('Стороны 1,2 м и 0,4 м; площадь равна 0,48 м².','Қабырғалары 1,2 м және 0,4 м; ауданы 0,48 м².') }],
};

const sorter = {
  id:'sorter-observation', title:T('Сигнал, действие, наблюдение','Сигнал, әрекет, бақылау'),
  why:T('Если сортировщик не меняет направление, в какой части схемы искать причину?', 'Сұрыптағыш бағытты өзгертпесе, себебін сызбаның қай бөлігінен іздеу керек?'),
  theory:[T('Датчик отвечает за наблюдение, правило — за решение, исполнитель — за действие. Начни с самого раннего события, которое должно произойти, но не произошло.', 'Датчик бақылайды, ереже шешім қабылдайды, орындаушы әрекет етеді. Болуға тиіс, бірақ болмаған ең алғашқы оқиғадан баста.'),T('Меняй одно условие за раз. Если в двух прогонах отличаются и объекты, и правило, по результату нельзя уверенно установить причину.', 'Бір уақытта бір шартты ғана өзгерт. Екі тәжірибеде заттар да, ереже де өзгерсе, себепті сенімді анықтай алмайсың.')],
  sources:[], studio:{lab:'engineering',context:'sorter-observation'},
  tasks:[{id:'trace',kind:'choice',prompt:T('Объект проехал мимо датчика, а журнал не показывает считывания. Что проверить первым?', 'Зат датчиктен өтті, бірақ журнал оқылу оқиғасын көрсетпеді. Алдымен нені тексеру керек?'),options:[option('signal','Видит ли датчик объект и передаёт ли сигнал','Датчик затты көре ме және сигнал жібере ме'),option('style','Цвет фона сцены','Көрініс фонының түсін')],expected:'signal',hint:T('Проследи цепочку с самого начала.','Тізбекті басынан тексер.'),explanation:T('Исполнитель не может отреагировать на сигнал, которого не было.','Орындаушы болмаған сигналға жауап бере алмайды.') }],
};

const circuit = {
  id:'virtual-circuit', dataset:{origin:'classroom'},title:T('Ток в учебной цепи','Оқу тізбегіндегі ток'),
  why:T('Переключатель меняет не сопротивление прибора, а наличие замкнутого пути. Проверь, как это видно на приборе.','Ажыратқыш кедергіні емес, тұйық жолдың бар-жоғын өзгертеді. Оның өлшеуіште қалай көрінетінін тексер.'),
  theory:[T('В идеальной модели с одним резистором при замкнутом выключателе I = U / R. Например, 4 В и 8 Ом дают 0,5 А.','Бір резисторы бар идеал модельде ажыратқыш тұйық болса, I = U / R. Мысалы, 4 В және 8 Ом кезінде ток 0,5 А болады.'),T('Разрыв лишает ток непрерывного пути. В данной модели амперметр показывает ноль, даже когда напряжение источника не изменилось. Это виртуальный опыт, а не инструкция по сборке реального устройства.','Үзік тізбекте токқа тұтас жол жоқ. Бұл модельде көздің кернеуі өзгермесе де, амперметр нөл көрсетеді. Бұл нақты құрылғы құрастыру нұсқауы емес, виртуал тәжірибе.')],
  sources:[],studio:{lab:'engineering',context:'virtual-circuit'},
  tasks:[{id:'current',kind:'numeric',expected:0.25,tolerance:0.002,quantity:'current',prompt:T('Идеальный источник 6 В и резистор 24 Ом. Какой ток в замкнутой цепи?', 'Идеал көз 6 В, резистор 24 Ом. Тұйық тізбектегі ток қандай?'),hint:T('Раздели напряжение на сопротивление.','Кернеуді кедергіге бөл.'),explanation:T('6 ÷ 24 = 0,25 А, или 250 мА.','6 ÷ 24 = 0,25 А, яғни 250 мА.')}],
};

const reading = {
  id:'reading-evidence',title:T('Пересказать без потери смысла','Мағынасын жоғалтпай мазмұндау'),
  why:T('Пересказ показывает понимание, а не умение заменять отдельные слова синонимами.', 'Мазмұндау жекелеген сөздерге синоним табуды емес, мәтінді түсінуді көрсетеді.'),
  theory:[T('Отдели событие и его причину от подробностей. Перескажи сначала без взгляда на текст, затем сверь, не добавил ли ты того, чего у автора нет.', 'Оқиға мен оның себебін қосымша мәліметтен ажырат. Алдымен мәтінге қарамай мазмұнда, кейін авторда жоқ нәрсені қосып қоймағаныңды тексер.')],
  sources:[source('Л. Н. Толстой · Война и мир (Викитека)','https://ru.wikisource.org/wiki/Война_и_мир_(Толстой)')],
  practice:{route:'learning:reading',label:T('Открыть «Войну и мир»','«Соғыс және бейбітшілік» романын ашу')},
  projectLink:{activity:'poster-lab',label:T('Пересказ на плакате','Плакаттағы мазмұндама'),
    transfer:T('Назови событие в заголовке, а причину изложи своими словами в основной строке. Проверь смысл и читаемость в миниатюре. Сохрани два варианта.',
      'Тақырыпта оқиғаны атап, негізгі жолда себебін өз сөзіңмен айт. Шағын көріністе мағынасы сақталғанын және мәтіннің оқылуын тексер. Екі нұсқаны сақта.')},
  tasks:[{id:'paraphrase',kind:'open',prompt:T('Перескажи своими словами: «Спор закончился молчанием: каждый считал, что уступил первым».', 'Өз сөзіңмен мазмұнда (мәтін орысша): «Спор закончился молчанием: каждый считал, что уступил первым». '),hint:T('Что произошло и как участники понимали причину?','Не болды және қатысушылар оның себебін қалай түсінді?'),explanation:T('Проверь смысл: спор прекратился без ответа; оба полагали, что уже уступили. Если твой пересказ сохраняет обе мысли без нового факта, отметь самопроверку.','Мағынасын тексер: дау жауапсыз аяқталды; екі жақ та өздерін бірінші болып жол бердік деп санады. Екі ой да сақталса және жаңа дерек қосылмаса, өзіндік тексеруді белгіле.') }],
};

const coverContrast = {
  id:'cover-contrast',
  title:T('Почему надпись теряется на фоне?','Неліктен жазу фонмен араласып кетеді?'),
  why:T('От афиши до карты: если важная надпись теряется, читатель может её не заметить. Один цвет может хорошо работать на одном фоне и плохо на другом.',
    'Афишада да, картада да маңызды жазу көмескі болса, оқырман оны байқамауы мүмкін. Бір түс бір фонда анық, басқа фонда көмескі көрінуі мүмкін.'),
  theory:[
    T('Яркостный контраст сравнивает, насколько светлы два цвета. Чем ближе они по светлоте, тем легче тонким буквам слиться с фоном.',
      'Жарықтық контрасты екі түстің қаншалықты ашық екенін салыстырады. Түстердің жарықтығы жақын болса, жіңішке әріптер фонмен араласып кетуі мүмкін.'),
    T('Чтобы проверить только цвет, оставь размер и форму букв прежними. На готовой работе отдельно проверь мелкий размер, ширину букв и пёстрый фон.',
      'Тек түсті тексеру үшін әріптердің өлшемі мен пішінін өзгертпе. Дайын жұмыста шағын өлшемді, әріптердің енін және ала-құла фонды бөлек тексер.'),
  ],
  sources:[source('W3C WAI · Understanding Contrast (Minimum)','https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html')],
  practice:{route:'cover:design',label:T('Проверить свою обложку','Өз мұқабамды тексеру')},
  tasks:[{id:'transfer',kind:'choice',expected:'dark',
    prompt:T('На светлой карте плохо видна светло-серая подпись. Размер менять нельзя. Какой вариант стоит проверить первым?',
      'Ашық картада ашық сұр жазу нашар көрінеді. Өлшемін өзгертуге болмайды. Алдымен нені тексерген жөн?'),
    options:[
      option('light','Ещё более светлые буквы','Одан да ашық әріптер'),
      option('dark','Более тёмные буквы','Қоюырақ әріптер'),
      option('style','Тот же цвет; перенести надпись в другой угол с тем же фоном','Түсін өзгертпей, жазуды сондай фоны бар басқа бұрышқа көшіру'),
    ],
    hint:T('В опыте менялся один цвет; карточка и буквы оставались на месте. Сравни светлоту каждой пары.',
      'Тәжірибеде бір түс өзгерді, ал карточка мен әріптер сол күйінде қалды. Әр жұптың жарықтығын салыстыр.'),
    explanation:T('Тёмные буквы на том же светлом участке увеличат яркостный контраст. Реальную подпись всё равно нужно проверить в её размере.',
      'Сол ашық фонда қою әріптер жарықтық контрастын арттырады. Дайын жазуды өзінің өлшемінде бәрібір тексеру қажет.'),
  }],
};

const conveyorMotion = {
  id:'conveyor-motion', dataset:{origin:'classroom'}, title:T('Как скорость ленты меняет путь?','Таспа жылдамдығы жолды қалай өзгертеді?'),
  why:T('Сначала предскажи перемещение, затем проверь результат в своей виртуальной сцене.','Алдымен орын ауыстыруды болжа, содан кейін виртуалды көріністе нәтижені тексер.'),
  theory:[
    T('При постоянной скорости путь равен s = v × t. Удвоение скорости за то же время удваивает путь.','Тұрақты жылдамдықта жол s = v × t. Бірдей уақытта жылдамдық екі есе артса, жол да екі есе артады.'),
    T('Модель ниже считает движение вместе с лентой без проскальзывания. В Studio сравни два запуска на одном участке: меняй только скорость. Столкновения, переход между лентами и падение могут изменить результат.','Төмендегі модель таспамен сырғанаусыз қозғалысты есептейді. Studio-да бір учаскеде екі сынақты салыстыр: тек жылдамдықты өзгерт. Соқтығысу, таспалар арасында өту және құлау нәтижені өзгертуі мүмкін.'),
  ],
  sources:[], studio:{lab:'engineering',context:'conveyor-motion'},
  tasks:[{id:'belt-distance',kind:'numeric',expected:6,tolerance:.01,quantity:'distance',
    prompt:T('Тело движется без проскальзывания со скоростью 2 м/с. Какой путь оно пройдёт за 3 с? Введи число с единицей.','Дене сырғанамай 2 м/с жылдамдықпен қозғалады. 3 с ішінде қандай жол жүреді? Сан мен өлшем бірлігін енгіз.'),
    hint:T('Умножь 2 м/с на 3 с. Секунды сократятся.','2 м/с мәнін 3 с мәніне көбейт. Секундтар қысқарады.'),
    explanation:T('Путь равен 6 м. В виртуальном опыте сравни движение за равное время.','Жол 6 м. Виртуалды тәжірибеде бірдей уақыттағы қозғалысты салыстыр.')}],
};
// The first task of each older lesson keeps its id and answer, so saved progress stays valid.
Object.assign(circuit.tasks[0],{variants:currentVariants,traps:[{value:4,hint:T('Ты разделил сопротивление на напряжение. Поменяй местами: I = U / R.','Кедергіні кернеуге бөлдің. Орнын ауыстыр: I = U / R.')}]});
conveyorMotion.tasks[0].variants=distanceVariants;
circuit.tasks.push(...moreCircuitTasks);sorter.tasks.push(...moreSensorTasks);conveyorMotion.tasks.push(...moreMotionTasks);
const module = (id, name, ...lessons) => ({id,name,lessons});
const publicSky=attachCourses([],[sky]),publicProgramming=attachCourses([],[programming]);
const skyCourse=publicSky.courses[0];
const legacyCourses = Object.freeze([
  {id:'space', subject:T('Космос','Ғарыш'), title:T('Земля, Луна и наблюдение','Жер, Ай және бақылау'), ...skyCourse,
   modules:[...(skyCourse?.modules??[]),module('measure',T('Геометрия моделей','Модель геометриясы'),scale),stationModule]},
  {id:'engineering', subject:T('Инженерия','Инженерия'), title:T('Умная линия','Ақылды желі'), modules:[
   module('power',T('Ток и питание','Ток және қорек'),circuit,...engineering.power),
   module('motion',T('Движение','Қозғалыс'),conveyorMotion,...engineering.motion),
   module('sensors',T('Датчики','Датчиктер'),sorter,...engineering.sensors),
   module('logic',T('Логика','Логика'),...engineering.logic),
   module('control',T('Управление и ремонт','Басқару және жөндеу'),...engineering.control)]},
  ...publicProgramming.courses,
  {id:'russian', subject:T('Русский язык','Орыс тілі'), title:T('Чтение и пересказ','Оқу және мазмұндау'), modules:[module('meaning',T('Смысл текста','Мәтіннің мағынасы'),reading)]},
  {id:'design', subject:T('Дизайн','Дизайн'), title:T('Изображение и текст','Кескін және мәтін'), modules:[module('legibility',T('Что замечает читатель','Оқырман нені байқайды'),coverContrast)]},
]);

const attached = attachCourses(legacyCourses,[history,statistics,photometry,...subjectPackages]);
export const rejected=attached.rejected;
// Lessons written in code continue a course after its first modules, whatever format those came in.
const continued={programming:programmingModules,russian:readingModules,'clear-writing':writingModules,'sampling-data':dataModules,'city-geography':cityModules,
 'time-economics':moneyModules,'water-changes':waterModules,design:designModules,'history-evidence':historyModules,'stellar-photometry':lightModules,'season-signals':seasonModules,space:moonModules};
export const courses=Object.freeze(attached.courses.map(c=>Object.hasOwn(continued,c.id)?{...c,modules:[...c.modules,...continued[c.id]]}:c));
export const rejectedCourses=[...publicSky.rejected,...publicProgramming.rejected,...rejected];
export const searchCourses=createCourseIndex(courses);

export function careerLesson(id,lang){
 const l=courses.flatMap(course=>course.modules.flatMap(module=>module.lessons)).find(lesson=>lesson.id===id);
 if(!l||!['ru','kk'].includes(lang))return null;
 const origin=lessonProvenance(l);
 if(origin.missingSource||origin.missingMedia||!l.theory[0]?.[lang])return null;
 return {title:l.title[lang],excerpt:l.theory[0][lang]};
}

// Only admitted packages may supply lesson guidance. No student answers,
// result keys or worked solutions are passed to the three-stage coach.
const subjectTopics={
 'water-changes':'workshop','season-signals':'atlas','clear-writing':'language',
 'city-geography':'atlas','time-economics':'data',
};
export const subjectLessonHints={...engineeringLessonHints,
 ...Object.fromEntries(Object.values(continued).flat().flatMap(m=>m.lessons).map(l=>[l.id,l.coach])),...Object.fromEntries(
 courses.filter(c=>Object.hasOwn(subjectTopics,c.id)).flatMap(c=>c.modules.flatMap(m=>
  m.lessons.filter(l=>l.check).map(l=>{
   const prompts=lang=>[l.question[lang],l.tasks[0].hint[lang],l.check[lang]];
   return [l.id,{topic:subjectTopics[c.id],ru:prompts('ru'),kk:prompts('kk')}];
  }))))};
