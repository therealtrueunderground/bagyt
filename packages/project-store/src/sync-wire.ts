import { decodeProject, MAX_PROJECT_BYTES } from '@bagyt/project-domain'

export type Target = Readonly<{ account: string; device: string; workspace: string; generation: string }>
export type Selection = { id: string; text: string }

const artifact = { artifact: 'document', toolId: 'bagyt-project', toolVersion: '1.0' }
const content = { contentId: 'workspace', contentRevision: '1.0' }
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
export function verify(ok: unknown): asserts ok {
  if (!ok) throw new DOMException('Invalid synchronization data', 'DataError')
}

export function id(value: unknown): string {
  verify(typeof value === 'string' && uuid.test(value) && value !== '00000000-0000-0000-0000-000000000000')
  return value
}

export function counter(value: unknown): bigint {
  verify(typeof value === 'string' && /^(0|[1-9][0-9]{0,18})$/.test(value))
  const n = BigInt(value)
  verify(n <= 9223372036854775807n)
  return n
}

const bytes = (text: string) => new TextEncoder().encode(text)
async function hash(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', bytes(text))
  return [...new Uint8Array(digest)].map(c => c.toString(16).padStart(2, '0')).join('')
}

export function payload(text: string) {
  const data = bytes(text)
  verify(data.length <= MAX_PROJECT_BYTES)
  let raw = ''
  for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(raw)
}

export async function manifest(target: Target, importId: string, selected: Selection[]) {
  const { workspace, generation } = target
  verify(counter(generation) > 0n && selected.length > 0 && selected.length <= 16)
  // Go hashes the *integer* generation, not its JSON wire representation.
  let lines = '["guest:1","' + id(workspace) + '",' + generation + ',"' + id(importId) + '"]\n'
  let size = 0
  const projects = []
  for (const p of selected) {
    const schemaVersion = decodeProject(p.text).v
    size += bytes(p.text).length
    verify(size <= 4 * MAX_PROJECT_BYTES)
    lines += JSON.stringify(['project', id(p.id), content.contentId, content.contentRevision]) + '\n'
    lines += JSON.stringify(['artifact', artifact.artifact, artifact.toolId, artifact.toolVersion,
      schemaVersion, await hash(p.text)]) + '\n'
    projects.push({ project: p.id, ...content, artifacts: [{ ...artifact, schemaVersion, payload: payload(p.text) }] })
  }
  return { workspace, generation, importId, projects, digest: await hash(lines) }
}

export type Outgoing = { base: string; operation: string; text: string }
export function mutation(generation: string, edit: Outgoing) {
  const { toolId, toolVersion } = artifact
  verify(counter(edit.base) > 0n)
  const schemaVersion = decodeProject(edit.text).v
  return { generation, operation: id(edit.operation), toolId, toolVersion, schemaVersion, payload: payload(edit.text) }
}

export function parsePage(raw: Record<string, unknown>, target: Target, after: string, limit: number) {
  verify(raw.workspace === target.workspace && raw.generation === target.generation && Array.isArray(raw.changes))
  const next = counter(raw.after)
  const head = counter(raw.head)
  const from = counter(after)
  verify(next >= from && head >= next && next - from === BigInt(raw.changes.length) &&
    raw.changes.length <= limit && (head === next || raw.changes.length === limit))
  const changes = raw.changes.map((item, index) => {
    verify(item && typeof item === 'object' && counter(item.change) === from + BigInt(index + 1) &&
      counter(item.revision) > 0n && typeof item.payload === 'string' &&
      item.payload.length <= 4 * Math.ceil(MAX_PROJECT_BYTES / 3))
    for (const [key, value] of Object.entries({ ...content, ...artifact })) verify(item[key] === value)
    const data = Uint8Array.from(atob(item.payload), c => c.charCodeAt(0))
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
    verify(decodeProject(text).v === item.schemaVersion)
    return { id: id(item.project), revision: String(item.revision), text }
  })
  return { next: String(next), more: head > next, changes }
}
