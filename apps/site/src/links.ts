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
  earth:'phenomenon:space-earth', seasons:earthLaunchTopic,
  orbit:'phenomenon:space-orbit', sky:'template:space-sky', year:'phenomenon:space-planet',
  algorithms:'subject:game', contrast:'concept:print-contrast', illustrator:'profession:clinic', timetable:'template:transit',
} as const;
export type Destination = keyof typeof topics | (typeof sections)[number] | 'settings';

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

// Only authored public hints cross into the Atlas. No arbitrary query copying.
export function editorLink(base: string | undefined, lang: Language, route: Destination, charyn = false, depth?: LightDistance, earth?: EarthState): string | null {
  try {
    const url = new URL(base ?? 'http://127.0.0.1:4179/');
    if (!['http:', 'https:'].includes(url.protocol) ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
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
      if (charyn || !(route === 'settings' || sections.some(section => section === route))) return null;
      url.hash = route;
    }
    return url.href;
  } catch {
    return null;
  }
}
