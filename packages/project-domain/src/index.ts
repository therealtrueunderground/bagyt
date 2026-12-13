import { squareRoute, type RoutePoint, type RouteResult } from '#route'
export type { RoutePoint, RouteResult } from '#route'

export type Kind = 'table' | 'display' | 'bench' | 'plant'
/** All distances are whole centimetres measured from the top left corner. */
export type Item = {
  id: string
  kind: Kind
  label: string
  x: number
  y: number
  width: number
  depth: number
}
// A flat rug changes the drawing, never the traversable floor. Keep it OUT of
// v1.items: older TS, Rust and Go readers all restrict that list to obstacles.
export type Rug = Omit<Item, 'kind'> & { kind: 'rug' }
export type PlanObject = Item | Rug
const rugsKey = 'plan-rugs-v1'
type ProjectHeader = {
  id: string
  title: string
}
/** V1 includes old non-spatial work. Do not infer that a v1 room is disposable. */
export type PlanProject = ProjectHeader & {
  v: 1
  room: { width: number; depth: number }
  items: Item[]
  extensions?: Record<string, unknown>
}
/** New tool documents have no plan. The tool owns and validates its own block;
 * an unfamiliar block can still be copied or exported without opening an editor. */
export type ToolProject = ProjectHeader & {
  v: 2
  extensions: Record<string, unknown>
}
export type Project = PlanProject | ToolProject
export type Command =
  | { type: 'add'; item: PlanObject }
  | { type: 'move'; id: string; x: number; y: number }
  | { type: 'resize'; id: string; width: number; depth: number }
  | { type: 'rotate'; id: string }
  | { type: 'remove'; id: string }
  | { type: 'title'; title: string }
  | { type: 'room'; width: number; depth: number }

export const MAX_PROJECT_BYTES = 1_048_576
export const MAX_ITEMS = 256

function requireValid(condition: unknown, field: string): asserts condition {
  if (!condition) throw new TypeError('Invalid project: ' + field)
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
}

function shape(value: unknown, keys: readonly string[]): asserts value is Record<string, unknown> {
  requireValid(record(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key)), 'fields')
}

function identifier(id: unknown) {
  requireValid(typeof id === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(id), 'identifier')
}

function caption(name: unknown) {
  requireValid(typeof name === 'string' && name.length <= 120 && name.trim() !== '' &&
    !/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(name), 'caption')
}

function length(value: unknown, min = 1): asserts value is number {
  requireValid(typeof value === 'number' && Number.isInteger(value) &&
    value >= min && value <= 100_000, 'centimetres')
}

// Extensions are inert JSON, never options, executable scripts or HTML. Keep the
// exact imported object text (including unknown decimal precision) while editing.
const opaque = new WeakMap<object, string>()

function validateExtension(value: unknown, depth = 2) {
  requireValid(depth <= 24, 'extension depth')
  if (typeof value === 'string') {
    requireValid(!/[\uD800-\uDFFF]/u.test(value), 'extension text')
    return
  }
  if (value === null || typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))) return
  if (Array.isArray(value)) {
    for (const entry of value) validateExtension(entry, depth + 1)
  } else {
    requireValid(record(value), 'extension data')
    for (const [key, entry] of Object.entries(value)) {
      requireValid(!/[\uD800-\uDFFF]/u.test(key) &&
        !['__proto__', 'prototype', 'constructor'].includes(key), 'invalid extension key')
      validateExtension(entry, depth + 1)
    }
  }
}

function validate(p: unknown): asserts p is Project {
  requireValid(record(p) && (p.v === 1 || p.v === 2), 'version')
  const fields = ['v', 'id', 'title']
  if (p.v === 1) fields.push('room', 'items')
  if (p.v === 2 || Object.hasOwn(p, 'extensions')) {
    requireValid(record(p.extensions), 'extensions')
    if (!opaque.has(p.extensions)) validateExtension(p.extensions)
    fields.push('extensions')
  }
  shape(p, fields)
  identifier(p.id)
  caption(p.title)
  if (p.v === 2) return
  shape(p.room, ['width', 'depth'])
  length(p.room.width)
  length(p.room.depth)
  requireValid(Array.isArray(p.items) && p.items.length <= MAX_ITEMS, 'items')
  validateObjects(p.items, p.room.width, p.room.depth, new Set(), false)
}

function validateObjects(items: unknown[], width: number, depth: number, ids: Set<unknown>, rugs: boolean) {
  for (const item of items) {
    shape(item, ['id', 'kind', 'label', 'x', 'y', 'width', 'depth'])
    identifier(item.id)
    requireValid(!ids.has(item.id), 'duplicate item')
    ids.add(item.id)
    requireValid(rugs ? item.kind === 'rug' : item.kind === 'table' || item.kind === 'display' ||
      item.kind === 'plant' || item.kind === 'bench', 'kind')
    caption(item.label)
    length(item.x, 0)
    length(item.y, 0)
    length(item.width)
    length(item.depth)
    requireValid(item.x + item.width <= width && item.y + item.depth <= depth, 'outside room')
  }
}

// An unknown or damaged block remains opaque. In particular, resaving a plan
// edited by an older client must never silently crop a rug or drop future data.
export function planRugs(plan: PlanProject): readonly Rug[] | null {
  const ext = plan.extensions
  if (!ext || !Object.hasOwn(ext, rugsKey)) return []
  const rugs = ext[rugsKey]
  if (!Array.isArray(rugs) || rugs.length + plan.items.length > MAX_ITEMS) return null
  try {
    const raw = opaque.get(ext)
    if (raw && !knownRugNumbers(ext, raw)) return null
    validateObjects(rugs, plan.room.width, plan.room.depth, new Set(plan.items.map(i => i.id)), true)
    return rugs
  } catch { return null }
}

/** Rendering order only. Do not persist this list or use it for pathfinding. */
export function planObjects(plan: PlanProject): readonly PlanObject[] {
  const rugs = planRugs(plan)
  return rugs?.length ? [...rugs, ...plan.items] : plan.items
}

export function newToolProject(title: string, extensions: Record<string, unknown>, id: string = crypto.randomUUID()): ToolProject {
  const draft = decodeProject(encodeProject({v: 2, id, title, extensions}))
  requireValid(draft.v === 2, 'tool envelope')
  return draft
}

export function newProject(title: string, id: string = crypto.randomUUID()): PlanProject {
  const project: PlanProject = {
    v: 1, id, title, room: { width: 640, depth: 420 },
    items: [
      { id: 'table-1', kind: 'table', label: 'Стол', x: 110, y: 170, width: 160, depth: 80 },
      { id: 'display-1', kind: 'display', label: 'Стенд', x: 390, y: 70, width: 100, depth: 40 },
    ],
  }
  validate(project)
  return project
}

/** No in-place changes: previous references remain valid undo snapshots. */
export function apply(project: PlanProject, command: Command): PlanProject
export function apply(project: Project, command: Command): Project
export function apply(project: Project, command: Command): Project {
  if (project.v !== 1) {
    requireValid(command.type === 'title', 'plan command on non-spatial work')
    const next = { ...project, title: command.title }
    validate(next)
    return next
  }
  const rugs = planRugs(project)
  let update: Partial<PlanProject>
  switch (command.type) {
    case 'title':
      update = { title: command.title }
      break
    case 'room':
      if (rugs) validateObjects([...rugs], command.width, command.depth, new Set(), true)
      update = { room: { width: command.width, depth: command.depth } }
      break
    case 'add':
      requireValid(project.items.length + (rugs?.length ?? 0) < MAX_ITEMS, 'items')
      requireValid(!rugs?.some(r => r.id === command.item.id), 'duplicate item')
      if (command.item.kind === 'rug') {
        requireValid(rugs, 'unknown floor covering')
        return replaceRugs(project, [...rugs, command.item])
      }
      update = { items: [...project.items, { ...command.item }] }
      break
    case 'move':
    case 'resize':
    case 'rotate':
    case 'remove': {
      if (rugs?.some(r => r.id === command.id)) return replaceRugs(project, transform(rugs, command))
      update = { items: transform(project.items, command) }
      break
    }
    default:
      throw new TypeError('Unsupported project command')
  }
  const next = { ...project, ...update }
  validate(next)
  return next
}

function transform<T extends PlanObject>(list: readonly T[], command: Extract<Command, {id:string}>) {
  const items = list.slice()
  const index = items.findIndex(item => item.id === command.id)
  const item = items[index]
  requireValid(item, 'missing item')
  if (command.type === 'remove') items.splice(index, 1)
  else if (command.type === 'rotate') items[index] = { ...item, width: item.depth, depth: item.width }
  else if (command.type === 'resize') items[index] = { ...item, width: command.width, depth: command.depth }
  else items[index] = { ...item, x: command.x, y: command.y }
  return items
}

function replaceRugs(plan: PlanProject, rugs: Rug[]) {
  validateObjects(rugs, plan.room.width, plan.room.depth, new Set(plan.items.map(i => i.id)), true)
  const next = setProjectExtension(plan, rugsKey, rugs)
  requireValid(next.v === 1, 'plan')
  return next
}

type Footprint = Pick<Item, 'x' | 'y' | 'width' | 'depth'>

/** V1 items all occupy floor space. Quarter turns already swap the extents.
 * Edge/corner contact is legal. Never infer height or support from a label. */
export function floorIntersection(a: Footprint, b: Footprint): Footprint | null {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y)
  const width = Math.min(a.x + a.width, b.x + b.width) - x
  const depth = Math.min(a.y + a.depth, b.y + b.depth) - y
  return width > 0 && depth > 0 ? { x, y, width, depth } : null
}

/** The free strip along one wall is not a route or an accessibility judgement. */
export function analyze(project: PlanProject): { overlaps: readonly [string, string][]; rightPassage: number } {
  const overlaps: [string, string][] = []
  let rightmost = 0
  for (const [i, a] of project.items.entries()) {
    rightmost = Math.max(rightmost, a.x + a.width)
    for (let j = i + 1; j < project.items.length; j++) {
      const b = project.items[j]!
      if (floorIntersection(a, b)) overlaps.push([a.id, b.id])
    }
  }
  return { overlaps, rightPassage: project.room.width - rightmost }
}

/** A hypothetical square moving through a plan, not a building-code assessment. */
export function planRoute(project: PlanProject, clearanceCm = 120, start?: RoutePoint, end?: RoutePoint): RouteResult {
  validate(project)
  requireValid(project.v === 1, 'not a plan')
  return squareRoute(project, clearanceCm, start, end)
}

function withinBudget(text: string) {
  requireValid(typeof text === 'string' && text.length <= MAX_PROJECT_BYTES &&
    new TextEncoder().encode(text).length <= MAX_PROJECT_BYTES, 'file size')
}

// After native JSON syntax validation, walk only structural tokens and key
// strings. JSON.parse alone silently discards duplicate members, including v.
function inspectJson(text: string): string | undefined {
  const stack: Set<string>[] = []
  let start = -1
  let raw: string | undefined
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}\[\]]|[-\d][\deE.+-]*/g)) {
    const token = match[0]
    if (match[1]) {
      const key: string = JSON.parse(token.slice(0, -match[1].length))
      const keys = stack[stack.length - 1]!
      requireValid(!keys.has(key), 'duplicate field')
      keys.add(key)
      if (stack.length === 1 && key === 'extensions') start = match.index! + token.length
    } else if (/^[-\d]/.test(token) && (start === -1 || raw !== undefined)) {
      // Avoid accepting 1e-500 as zero or 1.00000000000000001 as one cm.
      requireValid(/^\d+$/.test(token), 'integer format')
    } else if (token === '{' || token === '[') {
      requireValid(stack.length < 24, 'nesting')
      stack.push(new Set())
    } else if (token === '}' || token === ']') {
      stack.pop()
      if (stack.length === 1 && start !== -1 && raw === undefined) {
        raw = text.slice(start, match.index! + 1).trimStart()
      }
    }
  }
  return raw
}

function freezeJson(value: unknown) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeJson(child)
    Object.freeze(value)
  }
}

export function decodeProject(text: string): Project {
  withinBudget(text)
  const project: unknown = JSON.parse(text)
  const raw = inspectJson(text)
  validate(project)
  if (project.extensions) {
    requireValid(raw !== undefined, 'opaque payload')
    freezeJson(project.extensions)
    opaque.set(project.extensions, raw)
  }
  return project
}

export function encodeProject(project: Project): string {
  validate(project)
  const { extensions, ...known } = project
  let text = JSON.stringify(known)
  if (extensions) {
    const payload = opaque.get(extensions) ?? JSON.stringify(extensions)
    text = text.slice(0, -1) + ',"extensions":' + payload + '}'
  }
  withinBudget(text)
  return text
}

/** Update one owned extension without passing opaque siblings through JSON.stringify.
 * Raw payload is already duplicate-checked JSON. Only the selected member's
 * value span is rewritten: even an unknown 64-bit integer keeps its source bytes.
 */
export function setProjectExtension(project: Project, key: string, value: unknown): Project {
  validate(project)
  requireValid(/^[a-z][a-z0-9-]{0,95}$/.test(key) && key !== 'constructor' && key !== 'prototype', 'extension slot')
  validateExtension(value, 3)
  const replacement=JSON.stringify(value)
  requireValid(typeof replacement==='string', 'extension value')
  const existing=project.extensions
  if(!existing) return decodeProject(encodeProject({...project,extensions:{[key]:value}}))
  const raw=opaque.get(existing)
  if(!raw) return decodeProject(encodeProject({...project,extensions:{...existing,[key]:value}}))

  const span = extensionSpan(raw, key)
  const payload = span ? raw.slice(0,span[0])+replacement+raw.slice(span[1]) :
    raw.slice(0,-1)+(Object.keys(existing).length?',':'')+JSON.stringify(key)+':'+replacement+'}'
  const {extensions:_old,...known}=project
  return decodeProject(JSON.stringify(known).slice(0,-1)+',"extensions":'+payload+'}')
}

// JSON.parse may round 1.00000000000000001 to 1. Verify this owned slot's
// original integer tokens once per frozen extension, never reformat siblings.
const rugNumbers = new WeakMap<object, boolean>()
function knownRugNumbers(ext: object, raw: string): boolean {
  const cached = rugNumbers.get(ext)
  if (cached !== undefined) return cached
  const span = extensionSpan(raw, rugsKey)
  if (!span) return false
  let exact = true
  for (const [token] of raw.slice(...span).matchAll(/"(?:[^"\\]|\\.)*"|[-\d][\deE.+-]*/g)) {
    if (token[0] !== '"' && !/^\d+$/.test(token)) { exact = false; break }
  }
  rugNumbers.set(ext, exact)
  return exact
}

function extensionSpan(raw: string, key: string): [number,number] | undefined {
  let index=1
  const skip=()=>{while(index<raw.length&&/\s/.test(raw[index]!))index++}
  const stringEnd=()=>{
    index++
    while(index<raw.length){
      const ch=raw[index++]
      if(ch==='\\')index++
      else if(ch==='"')return
    }
  }
  skip()
  while(raw[index]==='"'){
    const keyStart=index
    stringEnd()
    const member:unknown=JSON.parse(raw.slice(keyStart,index))
    skip();index++ // colon
    const valueStart=index
    let depth=0
    while(index<raw.length){
      const ch=raw[index]
      if(ch==='"'){stringEnd();continue}
      if(depth===0&&(ch===','||ch==='}'))break
      if(ch==='{'||ch==='[')depth++
      else if(ch==='}'||ch===']')depth--
      index++
    }
    if(member===key) return [valueStart,index]
    if(raw[index]!==',')break
    index++;skip()
  }
}
