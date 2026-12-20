import {useEffect, useLayoutEffect, useMemo, useRef, useState} from "react";
import {ComponentEditor, DeveloperNotes, createPreset, copyAssembly, nextEdition, readParam} from "./community-editor";
import {KitGallery, KitPreview} from "./community-preview";
import {labKey,localLabStorage,openLabExample,waitForLab} from "./lab-bridge";
import {decodeLibrary,type Part} from "./lab-system-model";
import {communityDependencies,type CommunityDependency} from "./community-dependencies";
import {CommunityDependencyList} from "./community-dependency-list";
import {buildCommunityExample} from "./community-example";
import {
  COMMUNITY_MAX_BYTES, LEGACY_KITS, OFFICIAL_KITS, PRIMITIVES, PackageError,
  exportPackage, packageKey, parsePackage,
  type CommunityAction, type CommunityError, type CommunityLocale, type CommunityPackage,
  type CommunityPrimitive, type CommunityText, type ComponentPreset,
} from "./community-schema";
import {useCommunityRegistry, type CommunityStorage} from "./community";
import "./community.css";

type Labs = "engineering" | "intelligence";
interface CommunityLabProps {
  locale: CommunityLocale;
  storage?: CommunityStorage | undefined;
  onOpenLab?: ((lab: Labs) => void) | undefined;
  onOpenLesson?: ((id: "sorter-observation" | "logic-condition" | "virtual-circuit") => void) | undefined;
  complexity?: "simple" | "advanced" | undefined;
  onGuideContext?: ((value: {selected?: string; goal?: string; issue?: string; taskId?: string; tools?: readonly string[]}) => void) | undefined;
}

const errors: Record<CommunityError, CommunityText> = {
  size: {ru: "Файл слишком большой или сложный. Предел: 64 КиБ и 12 уровней вложенности.", kk: "Файл тым үлкен немесе күрделі. Шегі: 64 КиБ және 12 қабат."},
  syntax: {ru: "Не удалось прочитать JSON. Проверьте кавычки, запятые и скобки.", kk: "JSON оқылмады. Тырнақшаларды, үтір мен жақшаларды тексеріңіз."},
  unsupported: {ru: "Поддерживаются bagyt.community/v1 (API 1) и bagyt.community/v2 (API 2).", kk: "bagyt.community/v1 (API 1) және bagyt.community/v2 (API 2) қолданылады."},
  layout: {ru: "Проверьте позиции: до 32 объектов, по одному в ячейке поля 10 × 8.", kk: "Орындарды тексеріңіз: 10 × 8 торда әр ұяшықта бір нысаннан, барлығы 32-ге дейін."},
  wires: {ru: "Проверьте номера объектов, типы и занятость портов. Предел — 96 связей.", kk: "Нысан нөмірлерін, порт түрлерін және бос болуын тексеріңіз. Шегі — 96 байланыс."},
  cycle: {ru: "Замкнутая связь допустима только для возврата питания.", kk: "Тұйық байланыс тек қорек қайтарымы үшін рұқсат етіледі."},
  dependency: {ru: "Сверьте список базовых элементов со сборкой.", kk: "Негізгі элементтер тізімін құрастырмамен салыстырыңыз."},
  author: {ru: "Укажите псевдоним без контактных данных.", kk: "Байланыс деректерінсіз бүркеншік ат жазыңыз."},
  license: {ru: "Для местного каталога доступны только личные наборы и наборы без заявленной лицензии.", kk: "Жергілікті каталогта тек жеке және лицензиясы көрсетілмеген жинақтар қолжетімді."},
  placement: {ru: "Не удалось проверить пример или библиотеку проектов. Существующие работы не заменены.", kk: "Мысалды немесе жобалар кітапханасын тексеру мүмкін болмады. Қазіргі жұмыстар ауыстырылмады."},
  projectLimit: {ru: "В библиотеке уже 32 проекта. Добавьте сборку в существующий проект в инженерной лаборатории.", kk: "Кітапханада 32 жоба бар. Құрастырманы инженерия зертханасындағы бар жобаға қосыңыз."},
  projectConflict: {ru: "Библиотека проектов изменилась. Проверьте её перед повторным открытием примера.", kk: "Жобалар кітапханасы өзгерді. Мысалды қайта ашпас бұрын кітапхананы тексеріңіз."},
  fields: {ru: "Лишнее, повторённое или пропущенное поле. Сверьте пакет с примером.", kk: "Артық, қайталанған немесе жетіспейтін өріс бар. Пакетті мысалмен салыстырыңыз."},
  id: {ru: "Проверьте id пакета и компонентов. Начните с local. и используйте латиницу, цифры и дефис.", kk: "Пакет пен компоненттердің id мәнін тексеріңіз. local. деп бастап, латын әріптерін, сандарды және дефисті пайдаланыңыз."},
  reserved: {ru: "Идентификаторы bagyt. зарезервированы для неизменённых встроенных наборов.", kk: "bagyt. идентификаторлары тек өзгермеген кірістірілген жинақтарға арналған."},
  text: {ru: "Заполните названия и описания на двух языках. Используйте обычный текст без ссылок и разметки.", kk: "Атаулар мен сипаттамаларды екі тілде толтырыңыз. Сілтемесіз және белгілеусіз жай мәтін қолданыңыз."},
  components: {ru: "Нужно от 1 до 24 компонентов с уникальными идентификаторами.", kk: "Бірегей идентификаторы бар 1–24 компонент қажет."},
  primitive: {ru: "Такого базового элемента нет. Выберите элемент из справочника.", kk: "Мұндай негізгі элемент жоқ. Анықтамалықтан элемент таңдаңыз."},
  params: {ru: "Проверьте тип и диапазон параметра в справочнике.", kk: "Анықтамалықтан параметр түрі мен ауқымын тексеріңіз."},
  version: {ru: "Укажите версию вида 1.0.0.", kk: "Нұсқаны 1.0.0 түрінде көрсетіңіз."},
  conflict: {ru: "Версия с таким id уже установлена и отличается. Повысьте номер версии.", kk: "Осы id және нұсқамен басқа пакет орнатылған. Нұсқа нөмірін арттырыңыз."},
  limit: {ru: "Не хватает места. Экспортируйте и удалите ненужную версию.", kk: "Орын жеткіліксіз. Қажетсіз нұсқаны экспорттап, жойыңыз."},
  missing: {ru: "Версия не найдена. Обновите каталог.", kk: "Нұсқа табылмады. Каталогты жаңартыңыз."},
  storage: {ru: "Хранилище недоступно. Изменения не подтверждены. Попробуйте ещё раз.", kk: "Сақтау орны қолжетімсіз. Өзгерістер расталмады. Қайталап көріңіз."},
  corrupt: {ru: "Каталог не удалось проверить. Исходные данные не перезаписаны.", kk: "Каталогты тексеру мүмкін болмады. Бастапқы деректер өзгермеді."},
  file: {ru: "Не удалось прочитать или сохранить файл. Для импорта выберите JSON в UTF-8.", kk: "Файлды оқу немесе сақтау мүмкін болмады. Импорттау үшін UTF-8 JSON файлын таңдаңыз."},
  busy: {ru: "Каталог обновлён. Проверьте состояние и повторите действие.", kk: "Каталог жаңартылды. Күйін тексеріп, әрекетті қайталаңыз."},
};

const intelligence = new Set<CommunityPrimitive>(["compare", "and", "not", "loop", "classifier", "chart"]);
const classify = (p: CommunityPackage): Labs => p.components.every(c => intelligence.has(c.primitive)) ? "intelligence" : "engineering";
type Filter = "all" | "installed" | "local";
type Status = "installed" | "removed" | "enabled" | "disabled";
const statuses: Record<Status, CommunityText> = {
  installed: {ru: "Набор установлен. Компоненты доступны в палитре лаборатории.", kk: "Жинақ орнатылды. Компоненттер зертхана палитрасында қолжетімді."},
  removed: {ru: "Версия удалена. Сохранённые проекты не изменены.", kk: "Нұсқа жойылды. Сақталған жобалар өзгерген жоқ."},
  enabled: {ru: "Компоненты снова доступны в лаборатории.", kk: "Компоненттер зертханада қайтадан қолжетімді."},
  disabled: {ru: "Компоненты отключены. В проектах останутся ссылки на эту версию.", kk: "Компоненттер өшірілді. Жобаларда осы нұсқаға сілтемелер сақталады."},
};

function PackageContents({item, locale, copy}: {
  item: CommunityPackage;
  locale: CommunityLocale;
  copy?: (c: ComponentPreset) => void;
}) {
  return <ul className="bc-contents">
    {item.components.map(c => (
      <li key={c.componentId}>
        <div><strong>{c.title[locale]}</strong>
          <span>{PRIMITIVES[c.primitive].parameter ? readParam(c, locale) : c.primitive}</span>
        </div>
        {copy && <button type="button" onClick={() => copy(c)}
          aria-label={(locale === "ru" ? "Создать копию: " : "Көшірмесін жасау: ") + c.title[locale]}>
          {locale === "ru" ? "Копия" : "Көшірме"}</button>}
      </li>
    ))}
  </ul>;
}

export function CommunityLab({locale, storage, onGuideContext, onOpenLab, onOpenLesson, complexity}: CommunityLabProps) {
  const t = (ru: string, kk: string) => locale === "ru" ? ru : kk;
  const db = useCommunityRegistry(storage);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<CommunityPackage | null>(null);
  const [incoming, setIncoming] = useState<CommunityPackage | null>(null);
  const [removing, setRemoving] = useState<CommunityPackage | null>(null);
  const [error, setError] = useState<CommunityError | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [selected, setSelected] = useState<CommunityPrimitive | null>(null);
  const [details,setDetails] = useState<CommunityPackage | null>(null);
  const [opening,setOpening] = useState(false);
  const openingRef = useRef(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [reading, setReading] = useState(false);
  const file = useRef<HTMLInputElement>(null), searchControl=useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const guide = useRef(onGuideContext);
  const blocked = db.phase !== "ready" || reading || opening;
  const [checked,setChecked]=useState<'idle'|'reading'|'empty'|'unreadable'|{project:number;parts:Pick<Part,'id'|'kind'|'kit'>[]}>('idle');
  const checkTarget=useRef<HTMLElement>(null),restoredKey=useRef<string|null>(null);
  const checkControl=useRef<HTMLButtonElement>(null),checkHeading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{
    // Follow an explicit check only if focus is still on its control.
    // The async read must not steal focus from a different action.
    if(checked==='idle'||checked==='reading'||!checkControl.current||document.activeElement!==checkControl.current)return;
    checkHeading.current?.focus({preventScroll:true});
    checkHeading.current?.scrollIntoView({block:'start',behavior:'instant'});
  },[checked]);
  const checkedDependencies=useMemo(()=>typeof checked==='object'?communityDependencies(checked.parts,db.installed):[],[checked,db.installed]);
  useLayoutEffect(()=>{
    if(db.phase!=="ready"||!restoredKey.current)return;
    const key=restoredKey.current;restoredKey.current=null;
    if(document.activeElement!==document.body)return;
    Array.from(checkTarget.current?.querySelectorAll<HTMLElement>("[data-lab-dependency]")??[])
     .find(row=>row.dataset.labDependency===key)?.focus({preventScroll:true});
  },[db.phase,checkedDependencies]);
  const problem = db.phase === "corrupt" || db.phase === "storage" ? db.phase : error;
  const mode = draft ? "editor" : incoming ? "import" : removing ? "remove" : details ? "details" : "catalog";
  useEffect(() => {guide.current = onGuideContext;}, [onGuideContext]);
  useEffect(() => {
    const ru = locale === "ru";
    // Never pass the name, version or contents of an imported or authored kit.
    const kit = db.phase === "ready" && mode === "details" && details && (OFFICIAL_KITS.includes(details) || LEGACY_KITS.includes(details)) ? details : null;
    const enabled = kit ? db.installed.find(entry=>packageKey(entry.manifest)===packageKey(kit))?.enabled : undefined;
    const state = enabled === true ? (ru ? "Включён" : "Қосулы") : enabled === false
      ? (ru ? "Отключён" : "Өшірулі") : (ru ? "Не установлен" : "Орнатылмаған");
    guide.current?.({
      taskId: kit ? "community.details." + (enabled === true ? "active" : enabled === false ? "disabled" : "available") : "community." + mode,
      selected: kit ? [kit.title[locale] + " v" + kit.version, state, selected ? PRIMITIVES[selected].name[locale] : t("Вся сцена", "Бүкіл көрініс")].join(" · ") : "Community",
      goal: mode === "editor"
        ? (ru ? "Настроить компонент для повторного использования." : "Компонентті қайта пайдалану үшін баптау.")
        : enabled === true ? (ru ? "Открыть пример и проверить выбранный компонент." : "Мысалды ашып, таңдалған компонентті тексеру.")
        : enabled === false ? (ru ? "Проверить версию и включить набор." : "Нұсқаны тексеріп, жинақты қосу.")
        : (ru ? "Установить набор и применить его в лаборатории." : "Жинақты орнатып, зертханада қолдану."),
      tools: ru ? ["Каталог", "Редактор", "Импорт JSON"] : ["Каталог", "Редактор", "JSON импорты"],
      ...(problem ? {issue: errors[problem][locale]} : {}),
    });
  }, [selected, mode, problem, locale, details, db.phase, db.installed]);
  useEffect(() => {
    if (mode !== "catalog") {
      panel.current?.focus({preventScroll:true});
      panel.current?.scrollIntoView({block:"start"});
    }
    if (mode === "catalog" && opener.current) {
      const trigger = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>("[data-open-kit]") ?? [])
        .find(btn=>btn.dataset.openKit===opener.current?.dataset.openKit);
      (trigger ?? panel.current)?.focus();
      opener.current=null;
    }
  }, [mode]);
  useEffect(() => {
    if (problem) notice.current?.focus();
  }, [problem]);

  const installed = new Map(db.installed.map(item => [packageKey(item.manifest), item]));
  const custom = db.installed.map(x => x.manifest).filter(item => item.id.startsWith("local.")).reverse();
  const legacy = LEGACY_KITS.filter(kit=>installed.has(packageKey(kit)));
  const all = [...custom, ...OFFICIAL_KITS, ...legacy];
  const term = search.trim().toLowerCase();
  const shown = all.filter(p => {
    if (filter === "installed" && !installed.has(packageKey(p))) return false;
    if (filter === "local" && !p.id.startsWith("local.")) return false;
    return !term || [p.id, p.title.ru, p.title.kk, p.description[locale],
      ...p.components.flatMap(c => [c.primitive, c.title.ru, c.title.kk, PRIMITIVES[c.primitive].name[locale]])]
      .some(s => s.toLowerCase().includes(term));
  });
  const clear = () => {setStatus(null); setError(null);};
  function close() {
    setDraft(null); setIncoming(null); setRemoving(null);
    // Installing or toggling the open kit does not change the gallery tab.
    if (mode !== "details") setSelected(null);
  }
  function cancel() {clear(); close(); if (mode === "catalog" || mode === "details") {setDetails(null);setSelected(null);}}
  function edit(item: CommunityPackage) {
    clear(); setDraft(item); setSelected(item.components[0]?.primitive ?? null);
  }
  function fail(reason: unknown) {
    setStatus(null); setError(reason instanceof PackageError ? reason.code : "file");
  }
  async function commit(action: CommunityAction, result: Status) {
    clear();
    try {
      await db.commit(action);
      if (action.type === "install") {
        setSearch(""); setFilter("all");
        if (draft || incoming) setDetails(null);
      }
      if (action.type === "remove") setDetails(null);
      close(); if (draft || incoming || action.type === "remove") setSelected(null); setStatus(result);
    } catch (reason) {fail(reason);}
  }
  async function openExample(item:CommunityPackage) {
    if (!onOpenLab || blocked || openingRef.current || !installed.get(packageKey(item))?.enabled) return;
    clear();
    openingRef.current = true; setOpening(true);
    try {
      const example = buildCommunityExample(item,1,locale);
      const result = await openLabExample(storage,example);
      if (result !== "saved") {
        const byResult = {conflict:"projectConflict",storage:"storage",limit:"projectLimit",invalid:"placement"} as const;
        throw new PackageError(byResult[result]);
      }
      onOpenLab(classify(item));
    } catch (reason) {fail(reason);}
    finally {openingRef.current = false; setOpening(false);}
  }
  async function checkProject(){
    if(checked==='reading')return;
    setChecked('reading');
    try{
      // This is an explicit inspection of the active saved teaching scheme,
      // not a census of the owner's library and never a project write.
      await waitForLab();
      const raw=await (storage??localLabStorage).get(labKey);
      if(raw===null){setChecked('empty');return;}
      const stock=decodeLibrary(raw),active=stock?.projects.find(project=>project.id===stock.active);
      if(!active){setChecked('unreadable');return;}
      setChecked({project:active.id,parts:active.parts.filter(node=>node.kit).map(({id,kind,kit})=>({id,kind,kit:kit?{...kit}:null}))});
    }catch{setChecked('unreadable');}
  }
  function restoreInspected(item:CommunityDependency){
    if(!item.manifest||db.phase!=="ready")return;
    restoredKey.current=item.key;
    void commit({type:"install",manifest:item.manifest},item.mode==="disabled"?"enabled":"installed");
  }
  function download(manifest: CommunityPackage) {
    try {
      const blob = new Blob([exportPackage(manifest)], {type: "application/json;charset=utf-8"});
      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      try {
        link.href = url;
        link.download = manifest.id + "-" + manifest.version + ".bagyt.json";
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      setError(null);
    } catch (reason) {fail(reason);}
  }
  async function examine(upload: File | undefined) {
    if (!upload || blocked) return;
    clear(); setReading(true);
    try {
      if (upload.size > COMMUNITY_MAX_BYTES) throw new PackageError("size");
      const source = new TextDecoder("utf-8", {fatal: true}).decode(await upload.arrayBuffer());
      const manifest = parsePackage(source);
      const prior = installed.get(packageKey(manifest));
      if (prior && exportPackage(prior.manifest) !== exportPackage(manifest)) throw new PackageError("conflict");
      setIncoming(manifest);
      setSelected(manifest.components[0]?.primitive ?? null);
    } catch (reason) {fail(reason);}
    finally {setReading(false);}
  }
  const filters: Array<[Filter, string, number]> = [
    ["all", t("Все", "Барлығы"), all.length],
    ["installed", t("Установлены", "Орнатылған"), installed.size],
    ["local", t("Личные", "Жеке"), custom.length],
  ];
  function actions(item:CommunityPackage) {
    const key = packageKey(item);
    const entry=installed.get(key);
    const suffix = item.id.startsWith("bagyt.") && item.api === 1 ? item.id + "-legacy" : item.id;
    const local = item.id.startsWith("local.");
    const inDetail = mode === "details";
    const actionName = (label:string) => label + ": " + item.title[locale] + " · v" + item.version;
    return <div className="bc-card-bottom">
      <div className="bc-actions">
        {!entry ? <button type="button" className="bc-primary" disabled={blocked} data-testid={"community-install-" + suffix}
          aria-label={actionName(t("Установить","Орнату"))}
          onClick={()=>void commit({type:"install",manifest:item},"installed")}>{t("Установить","Орнату")}</button>
          : entry.enabled && onOpenLab && <button type="button" className="bc-primary" disabled={blocked}
            aria-label={actionName(t("Открыть пример","Мысалды ашу"))}
            data-testid={"community-example-" + suffix} onClick={()=>void openExample(item)}>
            {t("Открыть пример","Мысалды ашу")}</button>}
        {entry && <button type="button" aria-pressed={entry.enabled} disabled={blocked}
          aria-label={actionName(entry.enabled?t("Отключить","Өшіру"):t("Включить","Қосу"))}
          className={entry.enabled?"bc-link bc-toggle":"bc-primary"} data-testid={"community-toggle-" + suffix}
          onClick={()=>void commit({type:"toggle",key},entry.enabled?"disabled":"enabled")}>
          {entry.enabled?t("Отключить","Өшіру"):t("Включить","Қосу")}</button>}
        {entry?.enabled && onOpenLab && (inDetail || local) && <button type="button" className="bc-link"
          data-testid={"community-open-" + suffix} disabled={blocked} onClick={()=>onOpenLab(classify(item))}>
          {classify(item)==="intelligence"?t("В программирование","Бағдарламалауға"):t("В инженерию","Инженерияға")} →
        </button>}
        {entry?.enabled && !onOpenLab && <span className="bc-meta">{t("В палитре лаборатории","Зертхана палитрасында")}</span>}
      </div>
      {(inDetail || local) && <div className="bc-actions bc-manage">
        {entry && local && <button type="button" disabled={blocked} data-testid={"community-edit-" + suffix}
          onClick={()=>edit(nextEdition(item,db.installed))}>{t("Изменить","Өзгерту")}</button>}
        <button type="button" onClick={()=>download(item)} data-testid={"community-export-" + suffix}>
          {t("Экспорт","Экспорт")}</button>
        {entry && <button type="button" className="bc-danger" disabled={blocked} data-testid={"community-remove-" + suffix}
          aria-label={actionName(t("Удалить","Жою"))}
          onClick={()=>{clear();setRemoving(item);}}>{t("Удалить","Жою")}</button>}
      </div>}
    </div>;
  }
  const emptyScheme=t("Нет сохранённой учебной схемы.","Сақталған оқу сызбасы жоқ.");
  const unreadableScheme=t("Не удалось прочитать текущую схему. Она не изменена.","Ағымдағы сызба оқылмады. Ол өзгерген жоқ.");
  const checkState=checked==='empty'?emptyScheme:checked==='unreadable'?unreadableScheme:
    checked==='reading'?t("Проверяем сохранённую схему…","Сақталған сызба тексеріліп жатыр…"):
    typeof checked==='object'?t("Схема найдена. Отчёт ниже.","Сызба табылды. Есеп төменде."):'';
  const officialLegacy = details?.api===2 ? LEGACY_KITS.find(p=>p.id===details.id) : undefined;
  const lesson = details?.id==="bagyt.conveyor"?"sorter-observation":details?.id==="bagyt.logic-data"?"logic-condition":details?.id==="bagyt.electronics"?"virtual-circuit":null;
  return (
    <section className="bg-community" data-testid="community" aria-label="BAĞYT Community" lang={locale}>
      {mode === "catalog" && <header className="bc-header">
        <label className="bc-search" htmlFor="bc-catalog-search">
          {t("Поиск по компонентам", "Компоненттерді іздеу")}
          <input id="bc-catalog-search" ref={searchControl} type="search" value={search} maxLength={100}
            placeholder="Conveyor Kit" onChange={e => setSearch(e.currentTarget.value)}/>
        </label>
        <div className="bc-actions bc-catalog-actions">
          <button type="button" data-testid="community-create" disabled={blocked}
            aria-label={t("Создать компонент", "Компонент жасау")}
            onClick={() => edit(createPreset())}>{t("Создать", "Жасау")}</button>
          <button type="button" disabled={blocked} aria-label={t("Импорт JSON", "JSON импорты")} onClick={() => file.current?.click()}>
            {t("Импорт", "Импорт")}</button>
          <button type="button" className="bc-check" aria-disabled={checked==='reading'} ref={checkControl}
            aria-controls="bc-project-dependencies" aria-describedby="bc-check-hint"
            data-community-check-project onClick={event=>{
              if(checked!=='reading'){
                event.currentTarget.focus({preventScroll:true});
                void checkProject();
              }
            }}>
            {checked==='reading'?t("Читаем…","Оқылып жатыр…"):t("Сверить версии","Нұсқаларды тексеру")}</button>
          <input hidden type="file" data-testid="community-import" ref={file} accept=".json,application/json"
            onChange={event => {
              const chosen = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void examine(chosen);
            }}/>
        </div>
        <p className="bc-check-hint" id="bc-check-hint">
          {t("Проверка показывает точные версии в сохранённой учебной схеме. Ничего не меняет.",
              "Тексеру сақталған оқу сызбасындағы дәл нұсқаларды көрсетеді. Деректерді өзгертпейді.")}
        </p>
        <p className="bc-check-state" role="status" data-community-check-status>{checkState}</p>
      </header>}
      {problem && <div role="alert" tabIndex={-1} ref={notice} className="bc-error" data-testid="community-error" data-error-code={problem}>
        {errors[problem][locale]}
        {(db.phase === "corrupt" || db.phase === "storage") && <button type="button" onClick={() => {clear(); void db.reload();}}>
          {t("Прочитать заново", "Қайта оқу")}</button>}
      </div>}
      <div role="status" aria-live="polite" className="bc-status">
        {opening ? t("Создаём копию примера…","Мысалдың көшірмесі жасалып жатыр…") : reading ? t("Проверяем файл…", "Файл тексеріліп жатыр…") : db.phase === "loading" ? t("Читаем каталог…", "Каталог ашылып жатыр…")
          : db.phase === "saving" ? t("Сохраняем…", "Сақталып жатыр…") : !problem && status ? statuses[status][locale] : null}
      </div>
      <div ref={panel} tabIndex={-1} className="bc-panel">
        {draft && <ComponentEditor locale={locale} value={draft} saving={blocked} onSelect={setSelected} complexity={complexity}
          onChange={next => {clear(); setDraft(next);}} onCancel={cancel}
          onSave={() => void commit({type: "install", manifest: draft}, "installed")}/>}
        {incoming && <div className="bc-review" data-testid="community-import-preview">
          <span className="bc-kicker">{t("Предпросмотр импорта", "Импортты алдын ала көру")}</span>
          <h3>{incoming.title[locale]}</h3>
          <p className="bc-meta">{incoming.id} · v{incoming.version} · API {incoming.api}</p>
          <p>{incoming.description[locale]}</p>
          <KitPreview kit={incoming} locale={locale}/>
          <PackageContents item={incoming} locale={locale}/>
          <p className="bc-muted">{t("Формат, свойства и связи проверены. Только данные, без исполняемого кода. Авторство и права на чужие файлы не проверяются.",
            "Пішім, қасиеттер мен байланыстар тексерілді. Тек деректер, орындалатын код жоқ. Басқа файлдардың авторлығы мен құқықтары тексерілмейді.")}</p>
          <div className="bc-actions">
            <button type="button" className="bc-primary" disabled={blocked} data-testid="community-confirm-import"
              onClick={() => void commit({type: "install", manifest: incoming}, "installed")}>
              {t("Установить и включить", "Орнату және қосу")}</button>
            <button type="button" disabled={blocked} onClick={cancel}>{t("Отмена", "Бас тарту")}</button>
          </div>
        </div>}
        {removing && <div className="bc-review">
          <h3>{t("Удалить набор", "Жинақты жою")}: {removing.title[locale]} · v{removing.version}?</h3>
          <p>{t("Проекты сохранятся. Чтобы снова запустить их с этими компонентами, понадобится та же версия набора.",
            "Жобалар сақталады. Оларды осы компоненттермен қайта іске қосу үшін жинақтың дәл осы нұсқасы қажет.")}</p>
          {removing.id.startsWith("local.") && <p><strong>{t("Сначала экспортируйте свой набор. Встроенной копии нет.",
            "Алдымен өз жинағыңызды экспорттаңыз. Кірістірілген көшірмесі жоқ.")}</strong></p>}
          <div className="bc-actions">
            <button type="button" onClick={() => download(removing)}>{t("Экспорт JSON", "JSON экспорты")}</button>
            <button type="button" className="bc-danger" disabled={blocked} data-testid="community-confirm-remove"
              onClick={() => void commit({type: "remove", key: packageKey(removing)}, "removed")}>
              {t("Удалить версию", "Нұсқаны жою")}</button>
            <button type="button" disabled={blocked} onClick={cancel}>{t("Отмена", "Бас тарту")}</button>
          </div>
        </div>}
        {details && mode === "details" && <article className="bc-detail" data-testid="community-details"
          onKeyDown={e=>{if (e.key==="Escape" && !blocked && !e.defaultPrevented) {e.preventDefault();cancel();}}}>
          <div className="bc-actions">
            <button type="button" className="bc-link" onClick={cancel} disabled={blocked} data-testid="community-back">
              ← {t("К каталогу","Каталогқа")}</button>
          </div>
          <div className="bc-detail-title">
            <div>
              <h2>{details.title[locale]} <small>v{details.version}</small></h2>
              <p>{details.description[locale]}</p>
            </div>
            {actions(details)}
          </div>
          <div className="bc-detail-columns">
            <KitGallery kit={details} locale={locale} select={setSelected} copy={c=>edit(createPreset(c.primitive,c))}/>
            <aside className="bc-info bc-inspector">
              {lesson && onOpenLesson && <button type="button" className="bc-link" data-testid="community-lesson"
                onClick={()=>onOpenLesson(lesson)}>{t("Открыть урок","Сабақты ашу")}: {lesson==="logic-condition"
                  ? t("Граница условия","Шарттың шекарасы"):lesson==="virtual-circuit"
                    ? t("Виртуальная цепь","Виртуалды тізбек"):t("Сигнал и действие","Сигнал және әрекет")} →</button>}
              <button type="button" disabled={blocked} data-testid="community-clone-assembly"
                onClick={()=>edit(copyAssembly(details))}>{t("Скопировать в редактор","Редакторға көшіру")}</button>
              {installed.get(packageKey(details))?.enabled && onOpenLab && <p className="bc-muted">
                {t("Пример откроется как отдельный проект. Текущая работа останется на месте.",
                  "Мысал бөлек жоба ретінде ашылады. Ағымдағы жұмыс орнында қалады.")}</p>}
              <dl>
                <div><dt>{details.id.startsWith("bagyt.") ? t("Автор","Автор") : t("Автор по данным файла","Файлда көрсетілген автор")}</dt>
                  <dd>{details.meta?.author ?? (details.id.startsWith("bagyt.")?"BAĞYT":t("Не указан","Көрсетілмеген"))}</dd></div>
                <div><dt>{t("Лицензия","Лицензия")}</dt><dd>{details.meta?.license === "LicenseRef-Private"
                  ? t("Личное использование","Жеке пайдалану") : t("Не заявлена. Не распространять.","Көрсетілмеген. Таратпаңыз.")}</dd></div>
                <div><dt>{t("Совместимость","Үйлесімділік")}</dt>
                  <dd>BAĞYT · API {details.api} · {classify(details)==="intelligence"?"Intelligence Lab":"Engineering Lab"}</dd></div>
                <div><dt>{t("Зависимости","Тәуелділіктер")}</dt>
                  <dd>{details.meta?.requires.length
                    ? details.meta.requires.map(id=>PRIMITIVES[id].name[locale]).join(", ")
                    : t("Только ядро лаборатории","Тек зертхана ядросы")}</dd></div>
                {complexity==="advanced" && <div><dt>{t("Идентификатор","Идентификатор")}</dt><dd>{packageKey(details)}</dd></div>}
              </dl>
              {officialLegacy && !installed.has(packageKey(officialLegacy)) && <details className="bc-details">
                <summary>{t("Для прежних проектов","Бұрынғы жобалар үшін")}</summary>
                <p className="bc-muted">{t("Старые ссылки работают с версией 1.0.0. Восстановление не заменяет 2.0.0.",
                  "Бұрынғы сілтемелер 1.0.0 нұсқасымен жұмыс істейді. Қалпына келтіру 2.0.0 нұсқасын ауыстырмайды.")}</p>
                <button type="button" disabled={blocked} data-testid="community-restore-legacy"
                  onClick={()=>void commit({type:"install",manifest:officialLegacy},"installed")}>{t("Восстановить","Қалпына келтіру")} v1.0.0</button>
              </details>}
            </aside>
          </div>
          <details className="bc-details">
            <summary>{t("Все компоненты и настройки","Барлық компоненттер мен баптаулар")} · {details.components.length}</summary>
            <PackageContents item={details} locale={locale} copy={c=>edit(createPreset(c.primitive,c))}/>
          </details>
        </article>}
        {mode === "catalog" && <>
          <section ref={checkTarget} id="bc-project-dependencies" className="bc-project-dependencies"
           hidden={checked==='idle'||checked==='reading'} aria-labelledby="bc-project-versions"
           data-community-project-dependencies={typeof checked==='object'?'checked':checked}>
            <h2 id="bc-project-versions" ref={checkHeading} tabIndex={-1}>
              {t("Зависимости сохранённой схемы","Сақталған сызбаның тәуелділіктері")}</h2>
            {checked==='empty'&&<p data-community-project-empty>{emptyScheme}</p>}
            {checked==='unreadable'&&<p>{unreadableScheme}</p>}
            {typeof checked==='object'&&<div className="bc-dependency-report">
             <p data-community-inspected-project={checked.project}>{t("Сохранённая схема","Сақталған сызба")} #{checked.project}</p>
             {db.phase==='ready'||db.phase==='saving'?
              checked.parts.length?<CommunityDependencyList rows={checkedDependencies} locale={locale} ready={db.phase==='ready'}
               recover={restoreInspected} openImport={()=>file.current?.click()}/>:
               <p role="status">{t("Схема не использует пакеты Community.","Сызба Community жинақтарын пайдаланбайды.")}</p>:
              <p role="status">{t("Каталог версий пока недоступен. Совместимость не проверена.",
               "Нұсқалар каталогы әзірге қолжетімсіз. Үйлесімділік тексерілген жоқ.")}</p>}
            </div>}
          </section>
          <div className="bc-filter">
            <div className="bc-actions" role="group" aria-label={t("Фильтр каталога", "Каталог сүзгісі")}>
              {filters.map(([id, name, count]) => <button type="button" key={id} aria-pressed={filter === id}
                onClick={() => setFilter(id)}>{name} <span>{count}</span></button>)}
            </div>
            <span className="bc-meta">{t("Хранится на этом устройстве", "Осы құрылғыда сақталады")}</span>
          </div>
          {shown.length === 0 && <div className="bc-empty">
            <p role="status">{term ? t("Ничего не найдено. Попробуйте другое название.", "Ештеңе табылмады. Басқа атауды қолданып көріңіз.")
              : filter === "local" ? t("Создайте компонент или импортируйте файл JSON.", "Компонент жасаңыз немесе JSON файлын импорттаңыз.")
              : t("Выберите набор в каталоге, чтобы добавить его в лабораторию.", "Зертханаға қосу үшін каталогтан жинақ таңдаңыз.")}</p>
            <button type="button" data-community-reset onClick={() => {
              setFilter("all");setSearch("");searchControl.current?.focus();
            }}>
              {t("Показать все", "Барлығын көрсету")}</button>
          </div>}
          <div className="bc-grid">
            {shown.map(item => {
              const key = packageKey(item);
              const entry = installed.get(key);
              const local = item.id.startsWith("local.");

              return (
                <article key={key} className="bc-card" data-testid={"community-package-" + item.id}
                  data-package-id={item.id} data-version={item.version} data-enabled={entry?.enabled ?? false}
                  data-pack={local ? "local" : item.id}>
                  <div className="bc-cover">
                    <KitPreview kit={item} locale={locale}/>
                    <h2><button type="button" data-open-kit={key}
                      aria-label={item.title[locale] + " · v" + item.version + ": " + t("сцена и подробности","көрініс және мәліметтер")}
                      data-testid={"community-details-" + item.id + (!local && item.api === 1 ? "-legacy" : "")}
                      onClick={e=>{clear();opener.current=e.currentTarget;setDetails(item);setSelected(null);}}>
                      {item.title[locale]} <span aria-hidden="true">→</span>
                    </button></h2>
                  </div>
                  <div className="bc-card-line">
                    <span className="bc-meta">{local ? t("Личный набор", "Жеке жинақ") : "BAĞYT"} · v{item.version} · {t("Компоненты","Компоненттер")}: {item.components.length}</span>
                    {entry && <span className={entry.enabled ? "bc-on" : "bc-meta"}>
                      {entry.enabled ? t("Включён", "Қосулы") : t("Отключён", "Өшірулі")}
                    </span>}
                  </div>
                  <p className="bc-description">{item.description[locale]}</p>
                  {actions(item)}
                </article>
              );
            })}
          </div>
        </>}
      </div>
      {(mode === "catalog" || mode === "editor") && <DeveloperNotes locale={locale} download={download}/>}
    </section>
  );
}
