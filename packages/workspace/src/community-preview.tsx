import {useMemo, useState} from "react";
import {LabPreview} from "./lab-stage";
import {part, template, trace, type Problem} from "./lab-system-model";
import {buildCommunityExample} from "./community-example";
import {
  layoutFor, PACKAGE_PORTS, PRIMITIVES,
  type CommunityLocale as Locale, type CommunityPackage as Kit,
  type CommunityPrimitive as Kind, type ComponentPreset, type PortSignal,
} from "./community-schema";

const behavior: Record<Kind, [string,string]> = {
  source:["Подаёт предметы из выборки. Число повторов можно задать через вход цикла.", "Таңдамадағы заттарды береді. Қайталау санын цикл кірісі арқылы орнатуға болады."],
  conveyor:["Принимает и перемещает предметы. Внешний сигнал привода может остановить ленту.", "Заттарды қабылдап, жылжытады. Жетектің сыртқы сигналы таспаны тоқтата алады."],
  sensor:["Измеряет предмет, прибавляет поправку и передаёт результат как число.", "Затты өлшейді, түзетуді қосып, нәтижені сан ретінде береді."],
  sorter:["Разделяет поток на A и B. Внешний сигнал имеет приоритет над программой.", "Ағынды A мен B тармақтарына бөледі. Сыртқы сигнал бағдарламадан басым."],
  bin:["Принимает предметы до заданной вместимости.", "Заттарды орнатылған сыйымдылық шегіне дейін қабылдайды."],
  battery:["Задаёт напряжение в виртуальной цепи. Обратная связь замыкает контур.", "Виртуалды тізбектегі кернеуді белгілейді. Қайтарым желісі тізбекті тұйықтайды."],
  switch:["Открывает или замыкает цепь. Сравните показания до и после переключения.", "Тізбекті ажыратады немесе тұйықтайды. Ауыстырғанға дейінгі және кейінгі мәндерді салыстырыңыз."],
  motor:["Использует модель тока I = U / R. При наличии тока включает привод.", "I = U / R ток моделін қолданады. Ток бар кезде жетекті қосады."],
  lamp:["Светится при прохождении тока. Сравните две величины сопротивления.", "Ток өткенде жанады. Кедергінің екі мәнін салыстырыңыз."],
  compare:["Проверяет, не меньше ли входное число, чем заданный порог.", "Кіріс санының берілген шектен кем емес екенін тексереді."],
  and:["Выдаёт «да», только если оба сигнала истинны.", "Екі сигнал да ақиқат болғанда ғана «иә» деп жауап береді."],
  not:["Меняет истинное значение на ложное и наоборот.", "Ақиқат мәнді жалғанға, жалғанды ақиқатқа ауыстырады."],
  loop:["Повторяет подачу выборки от одного до пяти раз.", "Таңдаманы беруді бірден бес ретке дейін қайталайды."],
  classifier:["Сравнивает отсчёт с центрами двух групп учебных данных. Требуется обучение.", "Өлшемді оқу деректерінің екі тобының ортасымен салыстырады. Оқыту қажет."],
  chart:["Показывает показания датчика в выбранном масштабе.", "Датчик көрсетімдерін таңдалған масштабта көрсетеді."],
};
const signals: Record<PortSignal,[string,string]> = {
  item:["предмет","зат"], power:["питание","қуат"], return:["возврат","қайтарым"],
  number:["число","сан"], boolean:["да / нет","иә / жоқ"], cycles:["повторы","қайталау"],
};
const faults: Record<Problem,[string,string]> = {
  missing:["Нет нужного соединения", "Қажетті қосылым жоқ"],
  stopped:["Привод остановлен", "Жетек тоқтады"],
  unread:["Показание ещё не получено", "Көрсетім әлі алынбады"],
  untrained:["Обучите модель", "Модельді оқытыңыз"],
  full:["Накопитель заполнен", "Жинақтауыш толды"],
  empty:["Для запуска добавьте источник или нагрузку в лаборатории", "Іске қосу үшін зертханаға көз немесе жүктеме қосыңыз"],
  orphan:["Проверьте маршрут предмета", "Зат бағытын тексеріңіз"],
  obstructed:["Маршрут перекрыт другим объектом", "Бағытты басқа нысан жауып тұр"],
  misaligned:["Лента направлена в другую сторону", "Таспа басқа бағытқа қарап тұр"],
  disabled:["Лента выключена", "Таспа өшірулі"],
};
const word = (language: Locale, pair: readonly [string,string]) => pair[language === "ru" ? 0 : 1];

export function ComponentInfo({component, locale}: {component: ComponentPreset; locale: Locale}) {
  const spec = PRIMITIVES[component.primitive].parameter;
  const t = (ru: string, kk: string) => locale === "ru" ? ru : kk;
  const ports = PACKAGE_PORTS[component.primitive];
  return <div className="bc-info">
    <p>{word(locale, behavior[component.primitive])}</p>
    <dl>
      {(["input", "output"] as const).map(direction => <div key={direction}>
        <dt>{direction === "input" ? t("Входы", "Кірістер") : t("Выходы", "Шығыстар")}</dt>
        <dd>{Object.entries(ports[direction]).map(([key, type]) => key + " · " + word(locale, signals[type])).join(", ") || t("Нет", "Жоқ")}</dd>
      </div>)}
      {spec && <div><dt>{spec.name[locale]}</dt>
        <dd>{typeof spec.value === "boolean" ? (component.defaults[spec.key] ? t("Да","Иә") : t("Нет","Жоқ"))
          : String(component.defaults[spec.key] ?? "…") + " (" + spec.min + "…" + spec.max + ")"}</dd></div>}
    </dl>
  </div>;
}

export function ComponentView({component, locale, interactive=false}: {
  component:ComponentPreset; locale:Locale; interactive?:boolean;
}) {
  const example = useMemo(() => {
    const project = template("empty", 1, component.title[locale]);
    const display = {...component, version:"1.0.0", packageId:"local.preview"};
    project.parts = [part(component.primitive,1,0,0,display)];
    return project;
  }, [component, locale]);
  return <LabPreview project={example} locale={locale} height={interactive ? 270 : 135}
    title={component.title[locale] || component.primitive} interactive={interactive}/>;
}

export function KitPreview({kit, locale, interactive=false}: {kit:Kit;locale:Locale;interactive?:boolean}) {
  const sample = useMemo(() => {
    try {
      const project = buildCommunityExample(kit, 1, locale);
      // There is no animation stand-in. The timeline reads the host engine's real trace.
      return {project, run: trace(project)};
    } catch { return null; }
  }, [kit,locale]);
  const [offset, setOffset] = useState<number|null>(null);
  const t = (ru: string, kk: string) => locale === "ru" ? ru : kk;
  if (!sample) return <p className="bc-muted" role="status">{t("Проверьте поля и связи, чтобы увидеть модель.", "Модельді көру үшін өрістер мен байланыстарды тексеріңіз.")}</p>;
  const {project,run} = sample;
  const total = run.steps.length;
  const now = Math.min(offset ?? total,total);
  const frames = run.steps.slice(0,now);
  const lastReading = frames.filter(s => s.event === "read").at(-1);
  const counts = frames.reduce((acc,s) => {
    if (s.event === "bin" && s.branch) acc[s.branch]++;
    return acc;
  },{A:0,B:0});
  return <div className="bc-model" data-testid="community-preview" data-layout-nodes={project.parts.length}>
    <LabPreview project={project} locale={locale} height={interactive ? 320 : 182}
      interactive={interactive} title={kit.title[locale]} step={now}/>
    {interactive && <div className="bc-timeline">
      {total > 0 && <>
        <label>{t("Шаг примера","Мысал қадамы")} {now} / {total}
          <input type="range" min={0} max={total} step={1} data-testid="community-frame" value={now}
            onChange={e=>setOffset(e.currentTarget.valueAsNumber)}/>
        </label>
        <output data-testid="community-telemetry">
          {run.steps.some(x => x.event === "circuit")
            ? frames.filter(x=>x.event === "circuit").map(s => {
              const kind = project.parts.find(p => p.id === s.node)!.kind;
              return PRIMITIVES[kind].name[locale] + ": " + Number(s.value.toFixed(3)) + " A";
            }).join(" · ") || t("До запуска","Іске қосуға дейін")
            : (project.parts.some(x=>x.kind==="sorter")
              ? "A: " + counts.A + " · B: " + counts.B
              : t("Доставлено: ","Жеткізілді: ") + frames.filter(x=>x.event==="bin").length)
              + (lastReading ? " · x = " + lastReading.value : "")}
        </output>
      </>}
      {run.error && <p className="bc-muted">{word(locale, faults[run.error])}{run.fault ? " · #" + run.fault : ""}</p>}
      {!run.error && !layoutFor(kit).wires.length && <p className="bc-muted">{t("Компоненты без связей: разместите их в собственной схеме.","Байланысы жоқ компоненттерді өз сызбаңызға орналастырыңыз.")}</p>}
    </div>}
  </div>;
}

export function KitGallery({kit,locale,copy,select}: {
  kit: Kit; locale: Locale; copy?: (c:ComponentPreset)=>void; select:(kind:Kind|null)=>void;
}) {
  const [view, setView] = useState<string|null>(null);
  const current = kit.components.find(c=>c.componentId===view);
  const t = (ru: string, kk: string) => locale === "ru" ? ru : kk;
  const scene = layoutFor(kit);
  return <section className="bc-gallery" aria-label={t("Сцена и компоненты", "Көрініс пен компоненттер")}>
    <div className="bc-actions" role="group" aria-label={t("Вид модели", "Модель көрінісі")}>
      <button type="button" aria-pressed={!current} onClick={()=>{setView(null);select(null);}}
        data-testid="community-view-scene">{t("Вся сцена","Бүкіл көрініс")}</button>
      {kit.components.map(c=><button key={c.componentId} type="button" aria-pressed={c===current}
        data-testid={"community-view-" + c.componentId} onClick={()=>{setView(c.componentId);select(c.primitive);}}>
        {c.title[locale]}
      </button>)}
    </div>
    {current ? <>
      <ComponentView key={current.componentId} component={current} locale={locale} interactive/>
      <ComponentInfo component={current} locale={locale}/>
      {copy && <button type="button" onClick={()=>copy(current)} data-testid="community-clone-component">
        {t("Создать свою версию компонента", "Компоненттің өз нұсқаңызды жасаңыз")}</button>}
    </> : <>
      <KitPreview kit={kit} locale={locale} interactive/>
      <p className="bc-meta">{t("Объектов","Нысандар")}: {scene.nodes.length} · {t("Связей","Байланыстар")}: {scene.wires.length}</p>
    </>}
    <p className="bc-meta">{t("Поворот: потяните модель или нажмите стрелки. Масштаб: + и −. Сброс: 0.",
      "Бұру: үлгіні сүйреңіз немесе көрсеткі пернелерін басыңыз. Масштаб: + және −. Қалпына келтіру: 0.")}</p>
  </section>;
}
