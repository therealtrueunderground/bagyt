import {useId, useState} from "react";
import {AssemblyEditor} from "./community-assembly";
import {ComponentInfo, ComponentView} from "./community-preview";
import {appendNode, hasConnections, referencedNodes, removePreset} from "./community-composition";
import {
  COMMUNITY_API, COMMUNITY_FORMAT, COMMUNITY_MAX_COMPONENTS, PRIMITIVES, PRIMITIVE_IDS,
  asAssembly, layoutFor, exportPackage, preset, type CommunityLocale, type CommunityPackage, type CommunityPrimitive,
  type ComponentPreset, type InstalledPackage,
} from "./community-schema";

export function createPreset(primitive: CommunityPrimitive = "conveyor", source?: ComponentPreset): CommunityPackage {
  const id = globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
  const base = source ?? preset(primitive);
  return asAssembly({
    format: COMMUNITY_FORMAT, api: COMMUNITY_API, id: "local.p-" + id, version: "1.0.0",
    title: {...base.title},
    description: {
      ru: "Моя настройка для лаборатории. Добавьте компонент в проект и сравните результат.",
      kk: "Зертханаға арналған жеке баптауым. Компонентті жобаға қосып, нәтижені салыстырыңыз.",
    },
    components: [{...base, componentId: "main", title: {...base.title}, defaults: {...base.defaults}}],
  }, {nodes:[{ref:"main", col:0,row:0}], wires:[]});
}

export function copyAssembly(source: CommunityPackage): CommunityPackage {
  const draft = createPreset();
  return asAssembly({
    ...draft, title: {...source.title}, description: {...source.description},
    components: source.components.map(c => ({...c, title:{...c.title}, defaults:{...c.defaults}})),
  }, layoutFor(source));
}

export function nextEdition(source: CommunityPackage, installed: InstalledPackage[]) {
  const occupied = new Set(installed.filter(x => x.manifest.id === source.id).map(x => x.manifest.version));
  let version = source.version;
  while (occupied.has(version)) {
    const [major = 0, minor = 0, patch = 0] = version.split(".").map(Number);
    if (major === 9999 && minor === 9999 && patch === 9999) {
      return copyAssembly(source);
    }
    version = patch < 9999 ? [major, minor, patch + 1].join(".")
      : minor < 9999 ? [major, minor + 1, 0].join(".") : [major + 1, 0, 0].join(".");
  }
  return asAssembly({...source, version}, layoutFor(source));
}
export function readParam(c: ComponentPreset, locale: CommunityLocale) {
  const p = PRIMITIVES[c.primitive].parameter;
  if (!p) return PRIMITIVES[c.primitive].name[locale];
  const v = c.defaults[p.key];
  const val = typeof v === "boolean" ? (locale === "ru" ? (v ? "да" : "нет") : (v ? "иә" : "жоқ")) : String(v);
  return p.name[locale] + ": " + val;
}

interface EditorProps {
  locale: CommunityLocale;
  value: CommunityPackage;
  saving: boolean;
  onChange: (value: CommunityPackage) => void;
  onSave: () => void;
  onSelect: (primitive: CommunityPrimitive) => void;
  onCancel: () => void;
  complexity?: "simple" | "advanced" | undefined;
}
export function ComponentEditor({locale, value, saving, onChange, onSave, onSelect, onCancel, complexity}: EditorProps) {
  const t = (ru: string, kk: string) => locale === "ru" ? ru : kk;
  const [selected, select] = useState(0);
  const position = Math.min(selected, value.components.length - 1);
  const current = value.components[position]!;
  const setting = PRIMITIVES[current.primitive].parameter;
  const settingId = useId();
  const layout = layoutFor(value);
  const inUse = hasConnections(layout, referencedNodes(layout,current.componentId));
  const [expanded, setExpanded] = useState(complexity === "advanced" || layout.nodes.length > 1);
  function update(next: ComponentPreset) {
    const title = value.components.length === 1 ? {...next.title} : value.title;
    onChange({...value, title, components: value.components.map((x, i) => i === position ? next : x)});
  }
  function choose(primitive: CommunityPrimitive) {
    const base = preset(primitive);
    const old = PRIMITIVES[current.primitive].name;
    update({...base, componentId: current.componentId, title: {
      ru: current.title.ru === old.ru ? base.title.ru : current.title.ru,
      kk: current.title.kk === old.kk ? base.title.kk : current.title.kk,
    }});
    onSelect(primitive);
  }
  function append() {
    let index = value.components.length + 1;
    while (value.components.some(c => c.componentId === "part-" + index)) index++;
    const next = {...preset("sensor"), componentId: "part-" + index};
    onChange(asAssembly({...value, components: [...value.components, next]}, appendNode(layout,next.componentId) ?? layout));
    setExpanded(true);
    onSelect(next.primitive);
    select(value.components.length);
  }
  function remove() {
    const next = removePreset(value,position);
    if (!next || inUse) return;
    onChange(next);
    onSelect(next.components[0]!.primitive);
    select(0);
  }
  return (
    <form className="bc-editor" data-testid="community-editor" onSubmit={event => {event.preventDefault(); onSave();}}>
      <fieldset disabled={saving}>
        <legend>{t("Редактор компонентов", "Компоненттер редакторы")}</legend>
        <p className="bc-muted">{t("Настройте компонент один раз и добавляйте его в разные проекты. Новая версия не меняет прежние сборки.",
          "Компонентті бір рет баптап, бірнеше жобаға қосыңыз. Жаңа нұсқа бұрынғы құрастырмаларды өзгертпейді.")}</p>
        <div className="bc-actions bc-parts">
          {value.components.map((c, i) => (
            <button type="button" key={c.componentId} aria-pressed={i === position}
              onClick={() => {select(i); onSelect(c.primitive);}}>{i + 1}. {c.title[locale] || c.componentId}</button>
          ))}
          <button type="button" onClick={append} disabled={value.components.length >= COMMUNITY_MAX_COMPONENTS}
            data-testid="community-add-preset">+ {t("Ещё компонент", "Тағы бір компонент")}</button>
        </div>
        <div className="bc-form-grid">
          <div className="bc-fields">
            <label>{t("Базовый элемент", "Негізгі элемент")}
              <select data-testid="community-primitive" value={current.primitive} disabled={inUse}
                onChange={e => choose(e.currentTarget.value as CommunityPrimitive)}>
                {PRIMITIVE_IDS.map(id => <option key={id} value={id}>{PRIMITIVES[id].name[locale]}</option>)}
              </select>
            </label>
            {inUse && <p className="bc-meta">{t("Чтобы сменить тип или убрать компонент, сначала разъедините его порты в сборке.",
              "Түрін ауыстыру немесе компонентті алып тастау үшін алдымен құрастырмадағы порттарын ажыратыңыз.")}</p>}
            <div className="bc-pair">
              {(["ru", "kk"] as const).map(lang => (
                <label key={lang}>{lang === "ru" ? "Название · RU" : "Атауы · KK"}
                  <input lang={lang} type="text" required maxLength={64} data-testid={"community-name-" + lang}
                    value={current.title[lang]} onChange={e => update({...current, title: {...current.title, [lang]: e.currentTarget.value}})}/>
                </label>
              ))}
            </div>
            {setting && typeof setting.value === "number" &&
              <label>{setting.name[locale]} ({setting.min}…{setting.max})
                <input type="number" data-testid={"community-param-" + setting.key} required min={setting.min} max={setting.max}
                  step={1} value={String(current.defaults[setting.key] ?? "")}
                  onChange={e => update({...current, defaults: {[setting.key]: e.currentTarget.value === "" ? "" : e.currentTarget.valueAsNumber}})}/>
              </label>}
            {setting && typeof setting.value === "boolean" &&
              <label className="bc-check" htmlFor={settingId}>
                <input type="checkbox" id={settingId} data-testid={"community-param-" + setting.key}
                  checked={current.defaults[setting.key] === true}
                  onChange={e => update({...current, defaults: {[setting.key]: e.currentTarget.checked}})}/>
                {setting.name[locale]}
              </label>}
            {!setting && <p className="bc-muted">{t("Для этого логического блока важны входные сигналы. Настроек нет.",
              "Бұл логикалық блок кіріс сигналдарымен жұмыс істейді. Параметрлері жоқ.")}</p>}
            {value.components.length > 1 && <button type="button" className="bc-danger" onClick={remove} disabled={inUse}>
              {t("Убрать из набора", "Жинақтан алып тастау")}</button>}
          </div>
          <aside className="bc-preview">
            <span className="bc-kicker">{t("В палитре лаборатории", "Зертхана палитрасында")}</span>
            <h3>{current.title[locale] || PRIMITIVES[current.primitive].name[locale]}</h3>
            <ComponentView component={current} locale={locale}/>
            <ComponentInfo component={current} locale={locale}/>
            <p className="bc-meta">{current.componentId} · v{value.version}</p>
          </aside>
        </div>
        {value.components.length > 1 && <div className="bc-pair">
          {(["ru", "kk"] as const).map(lang => <label key={lang}>{lang === "ru" ? "Название набора · RU" : "Жинақ атауы · KK"}
            <input lang={lang} required maxLength={64} value={value.title[lang]}
              onChange={e => onChange({...value, title: {...value.title, [lang]: e.currentTarget.value}})}/>
          </label>)}
        </div>}
        <div className="bc-actions">
          <button type="button" aria-expanded={expanded} data-testid="community-assembly-toggle" onClick={()=>setExpanded(!expanded)}>
            {t("Сборка и соединения","Құрастырма мен байланыстар")} · {layout.nodes.length} / {layout.wires.length}
          </button>
        </div>
        {expanded && <AssemblyEditor locale={locale} kit={value} selected={current.componentId} onChange={onChange}/>}
        <details className="bc-details">
          <summary>{t("Описание и идентификатор", "Сипаттама және идентификатор")}</summary>
          <p className="bc-meta">{value.id} · v{value.version} · API {value.api}</p>
          {value.meta && <label>{t("Псевдоним автора (без личных данных)", "Автордың бүркеншік аты (жеке дерексіз)")}
            <input type="text" maxLength={48} data-testid="community-author" value={value.meta.author}
              onChange={e=>onChange({...value,meta:{...value.meta!,author:e.currentTarget.value}})}/>
          </label>}
          <div className="bc-pair">
            {(["ru", "kk"] as const).map(lang => <label key={lang}>{lang === "ru" ? "Описание · RU" : "Сипаттама · KK"}
              <textarea lang={lang} rows={3} maxLength={240} value={value.description[lang]}
                onChange={e => onChange({...value, description: {...value.description, [lang]: e.currentTarget.value}})}/>
            </label>)}
          </div>
        </details>
        <div className="bc-actions">
          <button type="submit" className="bc-primary" data-testid="community-save">
            {t("Сохранить и включить", "Сақтау және қосу")}</button>
          <button type="button" onClick={onCancel}>{t("Отмена", "Бас тарту")}</button>
        </div>
      </fieldset>
    </form>
  );
}

const example: CommunityPackage = {
  format: COMMUNITY_FORMAT, api: COMMUNITY_API, id: "local.slow-belt", version: "1.0.0",
  title: {ru: "Медленная лента", kk: "Баяу таспа"},
  description: {ru: "Сравните скорость двух лент.", kk: "Екі таспаның жылдамдығын салыстырыңыз."},
  components: [{
    componentId: "belt", primitive: "conveyor", title: {ru: "Лента 1", kk: "1-таспа"}, defaults: {speed: 1},
  }],
};

export function DeveloperNotes({locale, download}: {locale: CommunityLocale; download: (p: CommunityPackage) => void}) {
  const t = (ru: string, kk: string) => locale === "ru" ? ru : kk;
  return (
    <details className="bc-docs" data-testid="community-docs">
      <summary>{t("Для разработчиков: формат, пример и параметры", "Әзірлеушілерге: пішім, мысал және параметрлер")}</summary>
      <div className="bc-docs-content">
        <h3>{t("От JSON до проверки в проекте", "JSON файлынан жобада тексеруге дейін")}</h3>
        <ol>
          <li>{t("Скачайте пример, измените имена, id и скорость. Сохраните текст в UTF-8, до 64 КиБ.",
            "Мысалды жүктеп, атауларды, id мен жылдамдықты өзгертіңіз. Мәтінді UTF-8 пішімінде сақтаңыз, шегі 64 КиБ.")}</li>
          <li>{t("Импортируйте файл, проверьте состав и установите набор. В инженерной лаборатории добавьте ленту из расширений.",
            "Файлды импорттап, құрамын тексеріңіз де, жинақты орнатыңыз. Инженерия зертханасында кеңейтімдерден таспаны қосыңыз.")}</li>
          <li>{t("Сохраните проект. Отключите пакет и снова включите: блоки проекта должны сохраниться.",
            "Жобаны сақтаңыз. Пакетті өшіріп, қайта қосыңыз: жоба блоктары сақталуы керек.")}</li>
        </ol>
        <button type="button" onClick={() => download(example)}>{t("Скачать пример API 1", "API 1 мысалын жүктеп алу")}</button>
        <button type="button" onClick={() => download(asAssembly({...example,id:"local.slow-line"}, {
          nodes:[{ref:"@source",col:0,row:0},{ref:"belt",col:1,row:0},{ref:"@bin",col:2,row:0}],
          wires:[{from:1,output:"out",to:2,input:"in"},{from:2,output:"out",to:3,input:"in"}],
        }))}>{t("Скачать сборку API 2", "API 2 құрастырмасын жүктеп алу")}</button>
        <pre tabIndex={0}>{exportPackage(example)}</pre>
        <p>{t("API 2: формат bagyt.community/v2 добавляет meta (автор, лицензия, зависимости requires) и layout. Описывайте 1–32 объекта nodes с полями ref, col (0–9), row (0–7). ref — componentId или @тип элемента лаборатории; перечислите все такие типы в requires без @. В wires до 96 связей: from и to — номера объектов с 1; output и input — имена их портов. Для выхода и входа нужен одинаковый тип сигнала. Занятые порты и циклы, кроме возврата питания, не допускаются.",
          "API 2: bagyt.community/v2 пішімі meta (автор, лицензия, requires тәуелділіктері) және layout қосады. nodes ішінде ref, col (0–9), row (0–7) өрістері бар 1–32 нысанды жазыңыз. ref — componentId немесе @зертхана түрі; бұл түрлерді requires ішіне @ таңбасынсыз тізіңіз. wires ішінде 96 байланысқа дейін: from және to — нысандардың 1-ден басталатын нөмірі; output пен input — порт атаулары. Кіріс пен шығыс сигналдарының түрі бірдей болуы керек. Бос емес порттар мен қорек қайтарымынан басқа циклдерге жол берілмейді.")}</p>
        <p>{t("API 1. Укажите все поля примера. id: local. и 1–48 строчных латинских букв, цифр или дефисов, первый знак — буква. componentId: те же правила без префикса, до 40 знаков. Версия: три числа 0–9999 без начальных нулей. Названия RU/KK до 64 знаков, описания до 240.",
          "API 1. Мысалдағы барлық өрісті толтырыңыз. id: local. және 1–48 кіші латын әрпі, сан немесе дефис, бірінші таңба әріп болсын. componentId: префикссіз осы ереже, 40 таңбаға дейін. Нұсқа: әрқайсысы 0–9999 аралығындағы үш сан, басында артық нөл болмайды. RU/KK атаулары 64, сипаттамалары 240 таңбаға дейін.")}</p>
        <p>{t("В наборе 1–24 компонента с разными componentId. Порты задаёт лаборатория. Каждое поле defaults обязательно; числа целые. Неизвестные поля, адреса, разметка и исполняемые модули не поддерживаются. Импорт не запрашивает доступ к сети или устройству.",
          "Жинақта componentId мәндері әртүрлі 1–24 компонент болады. Порттарды зертхана белгілейді. defaults ішіндегі әр өріс міндетті; сандар бүтін болуы керек. Белгісіз өрістерге, сілтемелерге, белгілеуге және орындалатын модульдерге жол берілмейді. Импорт желіге не құрылғыға рұқсат сұрамайды.")}</p>
        <p>{t("Проекты ссылаются на id, version и componentId. Для изменений повышайте версию. Старые версии можно оставить установленными. В каталоге до 40 установленных версий, хранилище до 1 МиБ. Не включайте в файл личные данные.",
          "Жобалар id, version және componentId арқылы байланысады. Өзгеріс енгізгенде нұсқаны арттырыңыз. Бұрынғы нұсқалар орнатулы қала алады. Каталогқа 40 нұсқаға дейін орнатылады, сақтау шегі 1 МиБ. Файлға жеке деректерді қоспаңыз.")}</p>
        <div className="bc-reference">
          {PRIMITIVE_IDS.map(id => {
            const {parameter: p, name} = PRIMITIVES[id];
            return <div key={id}><strong>{name[locale]}</strong><code>{id}</code>
              <code>{p ? p.key + ": " + (typeof p.value === "boolean" ? "true | false" : p.min + "…" + p.max) : "{}"}</code>
            </div>;
          })}
        </div>
      </div>
    </details>
  );
}
