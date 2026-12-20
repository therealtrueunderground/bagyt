import { lightDistances, lightTopic, type LightDistance } from '@bagyt/journeys/light-launch';
import { earthLaunchQuery, earthLaunchTopic, encodeEarthLaunch } from '@bagyt/journeys/earth-launch';
import type { EarthState } from '@bagyt/journeys/earth-model';

export const projects = ['guide', 'nature', 'print'] as const;
export type Project = (typeof projects)[number];
export type Language = 'ru' | 'kk';

export const pages = ['home', 'how-it-works', 'features', 'apps', 'downloads', 'parents', 'support', 'about', 'legal'] as const;
export type Page = (typeof pages)[number];
export const sections = ['home', 'atlas', 'workshop', 'projects', 'path'] as const;
export const topics = {
  guide: 'profession:guide', nature: 'interest:nature', print: 'template:print',
  light: 'interest:light', plan: 'concept:plan', evidence: 'profession:evidence',
  languages: 'subject:guide', translation: 'phenomenon:guide', reading:'concept:guide-reading', shadows: lightTopic,
  curator:'profession:evidence-curator',
  game:'interest:game', code:'interest:game-code', robot:'interest:robot',
  clinic:'interest:clinic', transit:'interest:transit', space:'interest:space', poster:'interest:print-art',
  earth:'phenomenon:space-earth', seasons:earthLaunchTopic, charyn:'phenomenon:evidence-charyn',
  orbit:'phenomenon:space-orbit', sky:'template:space-sky', year:'phenomenon:space-planet',
  algorithms:'subject:game', contrast:'concept:print-contrast', illustrator:'profession:clinic', timetable:'template:transit',
} as const;
export type Destination = keyof typeof topics | (typeof sections)[number] | 'learn' | 'settings' | 'lunar' | 'create/cover' | 'studio/engineering/scene' | 'learn/conveyor-motion' | 'learn/stellar-distance';

export function preferences(search: string) {
  const query = new URLSearchParams(search);
  const project = projects.find(key => key === query.get('project')) ?? 'guide';
  const lang: Language = query.get('lang') === 'kk' ? 'kk' : 'ru';
  return { lang, project };
}

export function pageFrom(path: string): Page | 'missing' {
  const slug = path.replace(/\/index\.html$/, '/').replace(/\/$/, '');
  if (!slug) return 'home';
  return pages.find(key => key !== 'home' && slug === '/' + key) ?? 'missing';
}

export const pageLink = (page: Page, lang: Language, project: Project) =>
  '/' + (page === 'home' ? '' : page + '/') + '?lang=' + lang + '&project=' + project;

export const isLoopback = (hostname: string) => ['localhost','127.0.0.1','[::1]'].includes(hostname);

// A separately configured exact origin is required for a non-loopback preview.
// DNS names only: do not use TLS to opt into a redirect to a LAN device.
function allowedEditor(url: URL, previewOrigin?: string): boolean {
  if (url.username || url.password || url.search || url.hash) return false;
  if (isLoopback(url.hostname)) return (url.pathname === '/' || url.pathname === '/app/') && (url.protocol === 'http:' || url.protocol === 'https:');
  if (url.pathname !== '/' || !previewOrigin || url.protocol !== 'https:' || !url.hostname.includes('.') ||
      !/^[a-z0-9][a-z0-9.-]*\.[a-z][a-z0-9-]*$/.test(url.hostname) ||
      /\.(?:local|localhost|internal|home)$/.test(url.hostname)) return false;
  // Compare with the canonical origin exactly. No path, userinfo, query or
  // wildcard originates from a browser request or a fragment.
  return previewOrigin === url.origin;
}

export function editorBase(hostname: string, configured?: string, previewOrigin?: string, pageOrigin?: string): string | undefined {
  if (isLoopback(hostname)) {
    // Unified files can move to another port. Only this exact build option
    // selects the current loopback origin, never a request query or pathname.
    if (configured !== '/app/') return configured;
    try {
      const url = new URL(pageOrigin ?? '');
      if (pageOrigin !== url.origin || url.hostname !== hostname || !allowedEditor(url)) return '';
      return url.origin + '/app/';
    } catch { return ''; }
  }
  try {
    if (!configured) return '';
    const url = new URL(configured);
    return !isLoopback(url.hostname) && allowedEditor(url,previewOrigin) ? configured : '';
  } catch { return ''; }
}

// Only authored public hints cross into the Atlas. No arbitrary query copying.
export function editorLink(base: string | undefined, lang: Language, route: Destination, charyn = false, depth?: LightDistance, earth?: EarthState, previewOrigin?: string): string | null {
  try {
    const url = new URL(base ?? 'http://127.0.0.1:4179/');
    if (!allowedEditor(url, previewOrigin)) return null;
    if (lang !== 'kk' && lang !== 'ru') return null;
    if (depth !== undefined && (route !== 'shadows' || charyn || !lightDistances.includes(depth))) return null;
    if (earth !== undefined) {
      const encoded = encodeEarthLaunch(earth);
      if (!encoded || route !== 'seasons' || charyn) return null;
      url.searchParams.set(earthLaunchQuery, encoded);
    }
    url.searchParams.set('lang', lang);
    if (Object.hasOwn(topics, route)) {
      if (charyn && !projects.some(item => item === route)) return null;
      url.searchParams.set('topic', topics[route as keyof typeof topics]);
      if (charyn && route === 'guide') url.searchParams.set('source', 'charyn');
      if (depth !== undefined) url.searchParams.set('depth', String(depth));
      url.hash = 'atlas';
    } else {
      if (charyn || !(route === 'learn' || route === 'settings' || route === 'lunar' || route === 'create/cover' || route === 'studio/engineering/scene' || route === 'learn/conveyor-motion' || route === 'learn/stellar-distance' || sections.some(section => section === route))) return null;
      url.hash = route;
    }
    return url.href;
  } catch {
    return null;
  }
}
