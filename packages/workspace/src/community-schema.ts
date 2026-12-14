/** Data-only Community packages. Nothing in a package is executed. */
export type CommunityLocale = "ru" | "kk";
export type CommunityText = Record<CommunityLocale, string>;
export const COMMUNITY_FORMAT = "bagyt.community/v1";
export const COMMUNITY_API = 1;
export const COMMUNITY_MAX_BYTES = 64 * 1024;
export const COMMUNITY_MAX_INSTALLED = 40;
export const COMMUNITY_MAX_COMPONENTS = 24;
export const COMMUNITY_KEY = "bagyt.community.v1";

/** The host owns the port shapes and behavior. Manifests can connect these bounded primitives, never provide code. */
export interface CommunityParameter {
  key: string;
  name: CommunityText;
  value: number | boolean;
  min?: number;
  max?: number;
}
export interface PrimitiveSpec {
  name: CommunityText;
  parameter?: CommunityParameter;
}
function integer(ru: string, kk: string, key: string, labelRu: string, labelKk: string, min: number, max: number, value: number): PrimitiveSpec {
  return {name: {ru, kk}, parameter: {key, name: {ru: labelRu, kk: labelKk}, min, max, value}};
}
function flag(ru: string, kk: string, key: string, labelRu: string, labelKk: string, value: boolean): PrimitiveSpec {
  return {name: {ru, kk}, parameter: {key, name: {ru: labelRu, kk: labelKk}, value}};
}
export const PRIMITIVES = {
  conveyor: integer("Конвейер", "Конвейер", "speed", "Скорость", "Жылдамдық", 1, 4, 2),
  sensor: integer("Датчик", "Датчик", "offset", "Поправка", "Түзету", -10, 10, 0),
  sorter: flag("Сортировщик", "Сұрыптағыш", "reverse", "Поменять выходы местами", "Шығыстарды ауыстыру", false),
  source: integer("Подача", "Беру", "count", "Предметов за проход", "Бір айналымдағы зат саны", 1, 12, 6),
  bin: integer("Накопитель", "Жинақтауыш", "capacity", "Вместимость", "Сыйымдылық", 1, 60, 12),
  motor: integer("Мотор", "Қозғалтқыш", "resistance", "Сопротивление", "Кедергі", 1, 100, 8),
  battery: integer("Батарея", "Батарея", "voltage", "Напряжение", "Кернеу", 1, 12, 6),
  switch: flag("Выключатель", "Қосқыш", "closed", "Цепь замкнута", "Тізбек тұйықталған", true),
  lamp: integer("Лампа", "Шам", "resistance", "Сопротивление", "Кедергі", 1, 100, 12),
  compare: integer("Сравнение", "Салыстыру", "threshold", "Порог", "Шек", 0, 100, 5),
  and: {name: {ru: "Условие «И»", kk: "«ЖӘНЕ» шарты"}} as PrimitiveSpec,
  not: {name: {ru: "Отрицание «НЕ»", kk: "«ЕМЕС» терістеуі"}} as PrimitiveSpec,
  loop: integer("Цикл", "Цикл", "times", "Повторы", "Қайталау саны", 1, 5, 3),
  classifier: flag("Классификатор", "Жіктеуіш", "reverse", "Поменять классы местами", "Санаттарды ауыстыру", false),
  chart: integer("График", "График", "scale", "Масштаб", "Масштаб", 1, 4, 1),
};
export type CommunityPrimitive = keyof typeof PRIMITIVES;
export const PRIMITIVE_IDS = Object.keys(PRIMITIVES) as CommunityPrimitive[];
export type CommunityDefaults = Record<string, string | boolean | number>;
export interface ComponentPreset {
  componentId: string;
  title: CommunityText;
  primitive: CommunityPrimitive;
  defaults: CommunityDefaults;
}
export interface CommunityComponent extends ComponentPreset {
  packageId: string;
  version: string;
}
export const COMMUNITY_V2 = "bagyt.community/v2";
export const MAX_ASSEMBLY_NODES = 32;
export const MAX_ASSEMBLY_WIRES = 96;

export type PortSignal = "item" | "power" | "return" | "number" | "boolean" | "cycles";
export type KitLayout = {
  nodes: {ref: string; col: number; row: number}[];
  wires: {from: number; output: string; to: number; input: string}[];
};
export type PackageMeta = {
  author: string;
  license: "NOASSERTION" | "LicenseRef-Private";
  requires: CommunityPrimitive[];
};
export interface CommunityPackage {
  format: typeof COMMUNITY_FORMAT | typeof COMMUNITY_V2;
  api: 1 | 2;
  meta?: PackageMeta;
  layout?: KitLayout;
  id: string;
  version: string;
  title: CommunityText;
  description: CommunityText;
  components: ComponentPreset[];
}
export interface InstalledPackage {
  manifest: CommunityPackage;
  enabled: boolean;
}
export type CommunityError =
  | "size" | "syntax" | "unsupported" | "fields" | "id" | "reserved" | "text"
  | "components" | "primitive" | "params" | "version" | "conflict" | "limit"
  | "missing" | "storage" | "corrupt" | "file" | "busy"
  | "layout" | "wires" | "cycle" | "dependency" | "author" | "license" | "placement" | "projectLimit" | "projectConflict";

export class PackageError extends Error {
  readonly code: CommunityError;
  constructor(code: CommunityError) {
    super(code);
    this.name = "PackageError";
    this.code = code;
  }
}
function check(ok: unknown, code: CommunityError): asserts ok {
  if (!ok) throw new PackageError(code);
}
export function preset(primitive: CommunityPrimitive): ComponentPreset {
  const {name, parameter} = PRIMITIVES[primitive];
  return {
    componentId: primitive, primitive, title: {...name},
    defaults: parameter ? {[parameter.key]: parameter.value} : {},
  };
}
function bundled(id: string, title: string, ru: string, kk: string, primitives: CommunityPrimitive[]): CommunityPackage {
  return {
    format: COMMUNITY_FORMAT, api: COMMUNITY_API, id, version: "1.0.0",
    title: {ru: title, kk: title}, description: {ru, kk}, components: primitives.map(preset),
  };
}
const legacyOfficial = [
  bundled("bagyt.conveyor", "Conveyor Kit",
    "Соберите линию, настройте датчик и разделите поток предметов.",
    "Желі құрыңыз, датчикті реттеңіз және заттар ағынын бөліңіз.",
    ["source", "conveyor", "sensor", "sorter", "bin"]),
  bundled("bagyt.electronics", "Electronics Kit",
    "Замкните учебную цепь. Сравните работу лампы и мотора.",
    "Оқу тізбегін тұйықтаңыз. Шам мен қозғалтқыштың жұмысын салыстырыңыз.",
    ["battery", "switch", "lamp", "motor"]),
  bundled("bagyt.logic-data", "Logic & Data Kit",
    "Задайте условие, повторите опыт и постройте график на учебных данных.",
    "Шарт қойыңыз, тәжірибені қайталаңыз және оқу деректерімен график салыңыз.",
    ["compare", "and", "not", "loop", "classifier", "chart"]),
];

/**
 * Stable, data-only ABI of the package format. A compatibility test compares
 * every pin with the live lab registry; the lab also validates instantiated wires.
 */
type PortTable = {input: Record<string, PortSignal>; output: Record<string, PortSignal>};
export const PACKAGE_PORTS: Record<CommunityPrimitive, PortTable> = {
  source: {input: {cycles: "cycles"}, output: {out: "item"}},
  conveyor: {input: {in: "item", drive: "boolean"}, output: {out: "item"}},
  sensor: {input: {in: "item"}, output: {out: "item", value: "number"}},
  sorter: {input: {in: "item", test: "boolean"}, output: {yes: "item", no: "item"}},
  bin: {input: {in: "item"}, output: {}},
  battery: {input: {neg: "return"}, output: {pos: "power"}},
  switch: {input: {v: "power"}, output: {out: "power"}},
  motor: {input: {v: "power"}, output: {back: "return", drive: "boolean"}},
  lamp: {input: {v: "power"}, output: {back: "return", light: "boolean"}},
  compare: {input: {x: "number"}, output: {result: "boolean"}},
  and: {input: {a: "boolean", b: "boolean"}, output: {result: "boolean"}},
  not: {input: {a: "boolean"}, output: {result: "boolean"}},
  loop: {input: {}, output: {cycles: "cycles"}},
  classifier: {input: {x: "number"}, output: {result: "boolean"}},
  chart: {input: {x: "number"}, output: {}},
};
const cell = (ref: string, col: number, row: number) => ({ref, col, row});
const wire = (from: number, output: string, to: number, input: string) => ({from, output, to, input});
const line: KitLayout = {
  nodes: [cell("source", 0, 1), cell("conveyor", 1, 1), cell("sensor", 2, 1), cell("sorter", 3, 1),
    cell("bin", 4, 0), cell("bin", 4, 2)],
  wires: [wire(1, "out", 2, "in"), wire(2, "out", 3, "in"), wire(3, "out", 4, "in"),
    wire(4, "yes", 5, "in"), wire(4, "no", 6, "in")],
};
const circuit: KitLayout = {
  nodes: [cell("battery", 0, 1), cell("switch", 1, 1), cell("lamp", 2, 0), cell("motor", 2, 2)],
  wires: [wire(1, "pos", 2, "v"), wire(2, "out", 3, "v"), wire(3, "back", 1, "neg"),
    wire(2, "out", 4, "v"), wire(4, "back", 1, "neg")],
};
const program: KitLayout = {
  nodes: [
    ...line.nodes.map(n => ({...n, ref: "@" + n.ref})),
    cell("compare", 2, 3), cell("classifier", 2, 4), cell("and", 3, 4),
    cell("not", 4, 4), cell("loop", 0, 3), cell("chart", 1, 4),
  ],
  wires: [
    ...line.wires,
    wire(3, "value", 7, "x"), wire(3, "value", 8, "x"),
    wire(7, "result", 9, "a"), wire(8, "result", 9, "b"), wire(9, "result", 10, "a"),
    wire(10, "result", 4, "test"), wire(11, "cycles", 1, "cycles"), wire(3, "value", 12, "x"),
  ],
};
export function requiredHostParts(layout: KitLayout): CommunityPrimitive[] {
  return [...new Set(layout.nodes.filter(n => n.ref.startsWith("@")).map(n => n.ref.slice(1) as CommunityPrimitive))];
}
export function asAssembly(kit: CommunityPackage, layout: KitLayout, author = "local"): CommunityPackage {
  return {
    ...kit, format: COMMUNITY_V2, api: 2, layout,
    meta: {
      author: kit.meta?.author ?? author,
      license: kit.meta?.license ?? (kit.id.startsWith("local.") ? "LicenseRef-Private" : "NOASSERTION"),
      requires: requiredHostParts(layout),
    },
  };
}
const official = legacyOfficial.map(item => asAssembly(
  {...item, version: "2.0.0"},
  item.id === "bagyt.conveyor" ? line : item.id === "bagyt.electronics" ? circuit : program,
  "BAĞYT",
));
export function layoutFor(item: CommunityPackage): KitLayout {
  const existing = item.layout ?? official.find(kit => kit.id === item.id)?.layout;
  if (existing) return {nodes: existing.nodes.map(n => ({...n})), wires: existing.wires.map(w => ({...w}))};
  return {nodes: item.components.map((c, i) => cell(c.componentId, i % 6, Math.floor(i / 6))), wires: []};
}
export function nodeType(components: ComponentPreset[], ref: string): CommunityPrimitive {
  if (ref.startsWith("@")) {
    const key = ref.slice(1);
    check(owns(PRIMITIVES, key), "dependency");
    return key as CommunityPrimitive;
  }
  const component = components.find(c => c.componentId === ref);
  check(component, "layout");
  return component.primitive;
}
const isIndex = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max;
export function validateLayout(value: unknown, components: ComponentPreset[]): KitLayout {
  const raw = strictObject(value, ["nodes", "wires"]);
  check(Array.isArray(raw.nodes) && raw.nodes.length >= 1 && raw.nodes.length <= MAX_ASSEMBLY_NODES, "layout");
  check(Array.isArray(raw.wires) && raw.wires.length <= MAX_ASSEMBLY_WIRES, "wires");
  const taken = new Set<number>();
  const nodes = raw.nodes.map((node: unknown) => {
    const n = strictObject(node, ["ref", "col", "row"]);
    check(typeof n.ref === "string" && isIndex(n.col, 0, 9) && isIndex(n.row, 0, 7), "layout");
    const index = n.row * 10 + n.col;
    check(!taken.has(index), "layout");
    taken.add(index);
    return cell(n.ref, n.col, n.row);
  });
  const kinds = nodes.map(n => nodeType(components, n.ref));
  check(nodes.some(n => !n.ref.startsWith("@")), "layout");
  const wires: KitLayout["wires"] = [];
  const graph = new Map<number, number[]>();
  for (const item of raw.wires) {
    const w = strictObject(item, ["from", "output", "to", "input"]);
    check(isIndex(w.from, 1, nodes.length) && isIndex(w.to, 1, nodes.length) && w.from !== w.to, "wires");
    const from = w.from, to = w.to;
    const {output} = PACKAGE_PORTS[kinds[from - 1]!];
    const {input} = PACKAGE_PORTS[kinds[to - 1]!];
    check(typeof w.output === "string" && owns(output, w.output) && typeof w.input === "string" && owns(input, w.input), "wires");
    const signal = output[w.output];
    check(signal === input[w.input], "wires");
    check(!wires.some(x => (x.from === from && x.output === w.output && (signal === "item" || signal === "return"))
      || (x.to === to && x.input === w.input && signal !== "return")), "wires");
    if (signal !== "return") {
      const seen = new Set<number>();
      const reachesFrom = (at: number): boolean => {
        if (at === from) return true;
        if (seen.has(at)) return false;
        seen.add(at);
        return (graph.get(at) ?? []).some(reachesFrom);
      };
      check(!reachesFrom(to), "cycle");
      graph.set(from, [...(graph.get(from) ?? []), to]);
    }
    wires.push(wire(from, w.output, to, w.input));
  }
  return {nodes, wires};
}
function validateMeta(value: unknown, layout: KitLayout): PackageMeta {
  const raw = strictObject(value, ["author", "license", "requires"]);
  const author = label(raw.author, 48);
  check(!/[@]|\d{6,}/u.test(author), "author");
  check(raw.license === "NOASSERTION" || raw.license === "LicenseRef-Private", "license");
  const requires = requiredHostParts(layout);
  check(Array.isArray(raw.requires) && raw.requires.length === requires.length
    && requires.every(part => (raw.requires as unknown[]).includes(part)), "dependency");
  return {author, license: raw.license, requires};
}

const owns = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);
function strictObject(value: unknown, fields: string[]): Record<string, unknown> {
  check(typeof value === "object" && value !== null && !Array.isArray(value), "fields");
  check(Object.keys(value).length === fields.length && fields.every(key => owns(value, key)), "fields");
  return value as Record<string, unknown>;
}
function label(value: unknown, max: number) {
  check(typeof value === "string" && value.trim().length > 0 && value.length <= max, "text");
  // Plain labels only. No markup, URLs, bidi overrides or invisible controls.
  check(!/[<>\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufeff]/u.test(value), "text");
  check(!/(?:[a-z][a-z0-9+.-]*:\/\/|www\.|(?:javascript|file|data|vbscript):)/i.test(value), "text");
  return value.trim();
}
function localized(value: unknown, max = 64): CommunityText {
  const item = strictObject(value, ["ru", "kk"]);
  return {ru: label(item.ru, max), kk: label(item.kk, max)};
}
function component(value: unknown): ComponentPreset {
  const c = strictObject(value, ["componentId", "title", "primitive", "defaults"]);
  check(typeof c.componentId === "string" && /^[a-z][a-z0-9-]{0,39}$/.test(c.componentId)
    && c.componentId !== "constructor" && c.componentId !== "prototype", "id");
  check(typeof c.primitive === "string" && owns(PRIMITIVES, c.primitive), "primitive");
  const primitive = c.primitive as CommunityPrimitive;
  const p = PRIMITIVES[primitive].parameter;
  const values = strictObject(c.defaults, p ? [p.key] : []);
  const defaults: CommunityDefaults = {};
  if (p) {
    const v = values[p.key];
    if (typeof p.value === "boolean") {
      check(typeof v === "boolean", "params");
    } else {
      check(typeof v === "number" && Number.isSafeInteger(v) && v >= (p.min ?? 0) && v <= (p.max ?? 0), "params");
    }
    defaults[p.key] = v;
  }
  return {componentId: c.componentId, primitive, title: localized(c.title), defaults};
}
/** JSON.parse alone would quietly discard duplicate keys. Check keys and nesting first. */
function readJson(source: string, maxBytes: number): unknown {
  check(source.length <= maxBytes && new TextEncoder().encode(source).byteLength <= maxBytes, "size");
  const frames: Array<Set<string> | null> = [];
  try {
    for (let i = 0; i < source.length; i++) {
      const char = source[i];
      if (char === "{" || char === "[") {
        check(frames.length < 12, "size");
        frames.push(char === "{" ? new Set<string>() : null);
      } else if (char === "}" || char === "]") {
        frames.pop();
      } else if (char === '"') {
        const start = i++;
        while (i < source.length && source[i] !== '"') {
          if (source[i] === "\\") i++;
          i++;
        }
        check(i < source.length, "syntax");
        let end = i + 1;
        while (end < source.length && /\s/.test(source.charAt(end))) end++;
        const keys = frames[frames.length - 1];
        if (keys && source[end] === ":") {
          const key: string = JSON.parse(source.slice(start, i + 1));
          check(!keys.has(key) && !["constructor", "__proto__", "prototype"].includes(key), "fields");
          keys.add(key);
        }
      }
    }
    return JSON.parse(source);
  } catch (error) {
    if (error instanceof PackageError) throw error;
    throw new PackageError("syntax");
  }
}
const versionPattern = /^(?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,3})$/;
/** Reconstruct a whitelisted data object; never spread untrusted inputs into host objects. */
export function validatePackage(value: unknown): CommunityPackage {
  const v2 = typeof value === "object" && value !== null && "format" in value && value.format === COMMUNITY_V2;
  const fields = ["format", "api", "id", "version", "title", "description", "components"];
  const raw = strictObject(value, v2 ? [...fields, "layout", "meta"] : fields);
  check(v2 ? raw.api === 2 : raw.format === COMMUNITY_FORMAT && raw.api === COMMUNITY_API, "unsupported");
  check(typeof raw.id === "string" && /^(?:local|bagyt)\.[a-z][a-z0-9-]{0,47}$/.test(raw.id), "id");
  check(typeof raw.version === "string" && versionPattern.test(raw.version), "version");
  check(Array.isArray(raw.components) && raw.components.length > 0 && raw.components.length <= COMMUNITY_MAX_COMPONENTS, "components");
  const components: ComponentPreset[] = raw.components.map(component);
  check(new Set(components.map(c => c.componentId)).size === components.length, "components");
  const clean: CommunityPackage = {
    format: COMMUNITY_FORMAT, api: COMMUNITY_API, id: raw.id, version: raw.version,
    title: localized(raw.title), description: localized(raw.description, 240), components,
  };
  if (v2) {
    clean.format = COMMUNITY_V2;
    clean.api = 2;
    clean.layout = validateLayout(raw.layout, components);
    clean.meta = validateMeta(raw.meta, clean.layout);
  }
  if (clean.id.startsWith("bagyt.")) {
    const kit = (v2 ? official : legacyOfficial).find(entry => entry.id === clean.id);
    check(kit && JSON.stringify(kit) === JSON.stringify(clean), "reserved");
  }
  return clean;
}
export const LEGACY_KITS: readonly CommunityPackage[] = legacyOfficial.map(validatePackage);
export const OFFICIAL_KITS: readonly CommunityPackage[] = official.map(validatePackage);
export function parsePackage(source: string): CommunityPackage {
  return validatePackage(readJson(source, COMMUNITY_MAX_BYTES));
}
export function exportPackage(value: CommunityPackage): string {
  const valid = validatePackage(value);
  const pretty = JSON.stringify(valid, null, 2) + "\n";
  const raw = new TextEncoder().encode(pretty).byteLength <= COMMUNITY_MAX_BYTES ? pretty : JSON.stringify(valid);
  check(new TextEncoder().encode(raw).byteLength <= COMMUNITY_MAX_BYTES, "size");
  return raw;
}
export function packageKey(value: Pick<CommunityPackage, "id" | "version">) {
  return value.id + "@" + value.version;
}
export function parseInstalled(source: string | null): InstalledPackage[] {
  if (source === null) return [];
  const data = strictObject(readJson(source, 1024 * 1024), ["schema", "installed"]);
  check(data.schema === 1 && Array.isArray(data.installed) && data.installed.length <= COMMUNITY_MAX_INSTALLED, "corrupt");
  const entries = data.installed.map((raw: unknown) => {
    const entry = strictObject(raw, ["enabled", "manifest"]);
    check(typeof entry.enabled === "boolean", "corrupt");
    return {enabled: entry.enabled, manifest: validatePackage(entry.manifest)};
  });
  check(new Set(entries.map(entry => packageKey(entry.manifest))).size === entries.length, "corrupt");
  return entries;
}
export function encodeInstalled(installed: InstalledPackage[]) {
  const data = JSON.stringify({schema: 1, installed: installed.map(({enabled, manifest}) => ({enabled, manifest}))});
  check(new TextEncoder().encode(data).byteLength <= 1024 * 1024, "limit");
  return data;
}
export type CommunityAction =
  | {type: "install"; manifest: CommunityPackage}
  | {type: "toggle" | "remove"; key: string};
export function changeInstalled(state: InstalledPackage[], action: CommunityAction): InstalledPackage[] {
  if (action.type === "install") {
    const manifest = validatePackage(action.manifest);
    const key = packageKey(manifest);
    const existing = state.find(x => packageKey(x.manifest) === key);
    if (existing) {
      check(JSON.stringify(existing.manifest) === JSON.stringify(manifest), "conflict");
      return state.map(x => x === existing ? {...x, enabled: true} : x);
    }
    check(state.length < COMMUNITY_MAX_INSTALLED, "limit");
    return [...state, {manifest, enabled: true}];
  }
  check(state.some(x => packageKey(x.manifest) === action.key), "missing");
  if (action.type === "remove") return state.filter(x => packageKey(x.manifest) !== action.key);
  return state.map(x => packageKey(x.manifest) === action.key ? {...x, enabled: !x.enabled} : x);
}
export function activeComponents(state: InstalledPackage[]): CommunityComponent[] {
  return state.flatMap(({manifest, enabled}) => enabled ? manifest.components.map(c => ({
    ...c, title: {...c.title}, defaults: {...c.defaults}, packageId: manifest.id, version: manifest.version,
  })) : []);
}
