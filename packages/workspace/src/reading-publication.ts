import type {BookInfo} from './readingCore.ts'

const wikisource='https://ru.wikisource.org/wiki/Война_и_мир_(Толстой)'
const revisions=[
 {part:'Том 1',id:5138219},
 {part:'Том 2',id:5138221},
 {part:'Том 3',id:5138220},
 {part:'Том 4',id:5138218},
 {part:'Эпилог',id:5138217},
] as const
export const readingRightsSources=Object.freeze({
 wikisource,
 attribution:'https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use#7._Licensing_of_Content',
 licence:'https://creativecommons.org/licenses/by-sa/4.0/',
 kzRu:'https://www.gov.kz/org/adilet-bko/documents/details/477104?lang=ru',
 kzKk:'https://zan.gov.kz/api/documents/104305/kaz/download/pdf#page=37',
 author:'https://tolstoymuseum.ru/news/2023/11/22/70795/',
} as const)
const tolstoySources=Object.freeze(revisions.map(({part,id})=>Object.freeze({part,id,url:'https://ru.wikisource.org/w/index.php?oldid='+id})))

type CuratedPublication={fingerprint:string}&(
  | {kind:'wikisource';extent:'complete'|'excerpt';references:ReadonlyArray<(typeof tolstoySources)[number]>}
  | {kind:'bagyt';extent:'complete';release:'1'}
)
type Publication=CuratedPublication | {kind:'local'|'unknown';extent:'unknown'}

const catalogue=new Map<string,Readonly<CuratedPublication>>([
 ['tolstoy',Object.freeze({kind:'wikisource',extent:'complete',references:tolstoySources,
  fingerprint:'pages-sha256:48dfc92ba9518e67ff2cd77ad318777889dbf2d090a47a46c5b59819276547f9'})],
 ['tolstoy-scene',Object.freeze({kind:'wikisource',extent:'excerpt',references:Object.freeze(tolstoySources.slice(0,1)),
  fingerprint:'pages-sha256:b635badfdd3b58f4c9d31eccbdcab16fc82da2602d836f9e2e85d08d748cc48c'})],
 ['letter-ru',Object.freeze({kind:'bagyt',extent:'complete',release:'1',
  fingerprint:'pages-sha256:3a98e3382274ba7c12fb66c6f69cac7b13904fc92a98a89dcc7ec4beff3a5d21'})],
 ['letter-kk',Object.freeze({kind:'bagyt',extent:'complete',release:'1',
  fingerprint:'pages-sha256:e9ab3c6097f0d631cea1d39703d8ec38bfd57c6b95d9b7a5177004c3f7edfb8a'})],
])

/** A title, author string or claimed licence in an imported file never
 * confers catalogue attribution or permission. Only curated IDs do. */
export function readingPublication(work:Pick<BookInfo,'id'>):Readonly<Publication>{
 return catalogue.get(work.id)??{kind:work.id.startsWith('local-')?'local':'unknown',extent:'unknown'}
}


/** The curated passport is only authority for its exact text. Updating
 * a bundled edition requires a new reviewed fingerprint, not its old ID. */
export function matchesReadingPublication(work:Pick<BookInfo,'id'>,fingerprint:string):boolean{
 const record=catalogue.get(work.id)
 return record?record.fingerprint===fingerprint:work.id.startsWith('local-')
}
