/** Course prerequisites, actual Studio tools and their evidence contract.
 * Keeping these together allows lesson editions to fail closed, not disappear
 * into a route that silently supplies a different practical assignment. */
const t=(ru,kk)=>Object.freeze({ru,kk});
const task=(lesson,id)=>Object.freeze({lesson,id});
export const labTracks=Object.freeze({
 engineering:Object.freeze({
  kind:'spatial', first:'sorter-observation', final:'conveyor-motion',
  title:t('Что изменилось между двумя прогонами конвейера?','Конвейердің екі сынағының арасында не өзгерді?'),
  question:t('Как отличить изменение настройки ленты от изменения сцены или времени?',
    'Таспа баптауының өзгергенін көрініс не уақыт өзгерісінен қалай ажыратуға болады?'),
  work:t('Запиши прогноз и наблюдение для двух прогонов на одном такте. Оставь сцену и программу прежними, меняй только заданную скорость той же ленты. Сохрани проект.',
    'Бір тактідегі екі сынаққа болжам мен бақылауды жаз. Көрініс пен бағдарламаны өзгертпей, сол таспаның берілген жылдамдығын ғана өзгерт. Жобаны сақта.'),
  questionForConclusion:t('Назови изменённую настройку. Почему скорость ленты не доказывает такой же путь груза?',
    'Қай баптау өзгергенін ата. Таспа жылдамдығы жүктің де сондай жол жүргенін неге дәлелдемейді?'),
  measures:[t('Скорость ленты A, м/с','A таспасының жылдамдығы, м/с'),t('Скорость ленты B, м/с','B таспасының жылдамдығы, м/с'),t('Один и тот же такт','Бірдей такт')],
  steps:[task('sorter-observation','trace'),task('conveyor-motion','belt-distance')]
 }),
 space:Object.freeze({
  kind:'astro-research', first:'moon-phases', final:'stellar-distance',
  title:t('Почему одинаковый источник кажется тусклее?','Бірдей жарық көзі неге көмескі көрінеді?'),
  question:t('Может ли наблюдение измениться, если сам источник остался прежним? Отдели геометрию наблюдения от силы источника.',
    'Жарық көзі өзгермесе, бақылау нәтижесі өзгере ме? Бақылау геометриясын жарық көзінің қуатынан ажырат.'),
  work:t('В фотометрии оставь светимость одинаковой, удвой расстояние B и исключи ненулевой фон. Запиши прогноз, вывод и сравнение. Затем сохрани проект.',
    'Фотометрияда жарық қуатын бірдей қалдыр, B қашықтығын екі есе арттыр және нөлден өзге фонды алып таста. Болжамды, қорытындыны және салыстыруды жаз. Содан кейін жобаны сақта.'),
  questionForConclusion:t('Почему сравнение должно учитывать одинаковую светимость и фон?',
    'Салыстыруда жарық көздерінің қуаты бірдей болуын және фонды неге ескеру керек?'),
  measures:[t('Условный сигнал A','A шартты сигналы'),t('Условный сигнал B','B шартты сигналы'),t('Отношение A/B','A/B қатынасы')],
  steps:[task('moon-phases','origin'),task('stellar-distance','twice-distance')]
 }),
 intelligence:Object.freeze({
  kind:'int-research', first:'logic-condition', final:'sample-variation',
  title:t('Почему среднее меняется, хотя данные те же?','Дерек өзгермесе де, орташа мән неге өзгереді?'),
  question:t('Влияет ли выбор нескольких строк на вывод о целом наборе? Сначала отдели правило отбора от исходных значений.',
    'Бірнеше жолды таңдау толық жинақ туралы қорытындыға әсер ете ме? Алдымен іріктеу ережесін бастапқы мәндерден ажырат.'),
  work:t('В учебной статистике задай свой прогноз среднего и размер выборки меньше числа строк. Запиши сравнение при двух разных ключах, оставив те же данные, столбец и размер. Сохрани проект.',
    'Оқу статистикасында орташа мәнге болжам бер, іріктеме көлемін жолдар санынан аз ал. Дерек, баған және көлемді өзгертпей, екі бөлек кілтпен салыстыруды жаз. Жобаны сақта.'),
  questionForConclusion:t('Что менялось в выборках и почему полное среднее осталось прежним?',
    'Іріктемелерде не өзгерді және толық жинақтың орташа мәні неге сол күйінде қалды?'),
  measures:[t('Среднее выборки A','A іріктемесінің орташа мәні'),t('Среднее выборки B','B іріктемесінің орташа мәні'),t('Среднее всего набора','Толық жинақтың орташа мәні')],
  steps:[task('logic-condition','boundary'),task('sample-variation','sample-result')]
 })
});
export const labTrackForLesson=(id)=>Object.keys(labTracks).find(key=>labTracks[key].steps.some(step=>step.lesson===id));
export function trackStatus(id,catalog,progress){
 const spec=Object.hasOwn(labTracks,id)?labTracks[id]:undefined;
 if(!spec)return null;
 const byId=new Map(catalog.flatMap(c=>c.modules.flatMap(m=>m.lessons)).map(l=>[l.id,l]));
 const steps=spec.steps.map(step=>{
  const lesson=byId.get(step.lesson),hasTask=lesson?.tasks.some(task=>task.id===step.id);
  return {...step,title:lesson?.title,available:Boolean(hasTask),
   completed:Boolean(hasTask&&progress.lessons[step.lesson]?.tasks[step.id]?.attempts?.some(a=>a.status==='correct'))};
 });
 return {steps,ready:steps.every(step=>step.completed),available:steps.every(step=>step.available)};
}

const key=x=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,110}$/.test(x);
const number=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e8;
const conclusion=x=>typeof x==='string'&&x===x.trim()&&x.length>=4&&x.length<=320&&
 !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(x);
export const reportLimit=8;
export function readLabTrackReport(x,id){
 if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==8||x.version!==1||x.track!==id||
  !Object.hasOwn(labTracks,id)||!key(x.project)||!key(x.slot)||!Number.isSafeInteger(x.revision)||x.revision<1||
  !Array.isArray(x.records)||x.records.length!==(id==='space'?1:2)||!x.records.every(key)||new Set(x.records).size!==x.records.length||
  !Array.isArray(x.values)||x.values.length!==3||!x.values.every(number)||!conclusion(x.conclusion))return null;
 return {version:1,track:id,project:x.project,slot:x.slot,revision:x.revision,records:[...x.records],values:[...x.values],conclusion:x.conclusion};
}
