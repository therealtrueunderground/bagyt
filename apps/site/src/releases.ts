/** Packages that anybody can download. The files themselves live in GitHub Releases, the list is written by scripts/release.mjs. */
import { published } from './published.ts'

export const kinds = ['exe', 'apk', 'deb', 'appimage'] as const
export type Kind = typeof kinds[number]
export type System = 'windows' | 'android' | 'linux' | 'macos' | 'ios' | 'chromeos'
export type Package = { kind: Kind; version: string; date: string; file: string; bytes: number; sha256: string }

export const repository = 'https://github.com/therealtrueunderground/bagyt'
export const systemOf: Record<Kind, System> = { exe: 'windows', apk: 'android', deb: 'linux', appimage: 'linux' }
const names: Record<Kind, string> = { exe: 'windows-x64.exe', apk: 'android.apk', deb: 'linux-amd64.deb', appimage: 'linux-x86_64.AppImage' }
/** One name for one kind and version: a link can only lead to a file of ours. */
export const fileName = (kind: Kind, version: string) => `bagyt-${version}-${names[kind]}`
export const address = (item: Package) => `${repository}/releases/download/v${item.version}/${item.file}`
export const notes = (version: string) => `${repository}/releases/tag/v${version}`

export function isPackage(x: unknown): x is Package {
  if (!x || typeof x !== 'object' || Object.keys(x).sort().join() !== 'bytes,date,file,kind,sha256,version') return false
  const { kind, version, date, file, bytes, sha256 } = x as Package
  if (!kinds.includes(kind) || typeof version !== 'string' || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version) || file !== fileName(kind, version)) return false
  if (typeof date !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(date)) return false
  const day = Date.parse(date)
  return Number.isFinite(day) && new Date(day).toISOString().startsWith(date) && Number.isSafeInteger(bytes) && bytes > 100_000 && bytes < 512 * 1024 ** 2 &&
    typeof sha256 === 'string' && /^[0-9a-f]{64}$/.test(sha256)
}
export const packages: readonly Package[] = (published as readonly unknown[]).filter(isPackage)
export const packagesFor = (system: System | undefined) => packages.filter(item => systemOf[item.kind] === system)
/** Megabytes the way a person sees them next to a download. */
export const size = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6))} МБ`

/** A hint for the page, never a reason to refuse: every other package stays one line below. */
export function systemFrom(agent: string, touchPoints = 0): System | undefined {
  if (/Windows Phone/i.test(agent)) return undefined
  if (/CrOS/i.test(agent)) return 'chromeos'
  if (/Android/i.test(agent)) return 'android'
  if (/iPhone|iPad|iPod/i.test(agent) || (/Macintosh/i.test(agent) && touchPoints > 1)) return 'ios'
  if (/Windows NT/i.test(agent)) return 'windows'
  if (/Macintosh|Mac OS X/i.test(agent)) return 'macos'
  return /Linux/i.test(agent) ? 'linux' : undefined
}
