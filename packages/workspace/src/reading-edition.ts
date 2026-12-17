import type {Book} from './readingCore.ts'

export const readingEditionId=/^pages-sha256:[a-f0-9]{64}$/

/** Notes use page indexes, so bind them to the actual paginated edition,
 * including language, chapter boundaries and text, not a mutable title or
 * an imported filename. No text leaves the browser. */
export async function readingEdition(book:Book):Promise<string>{
 if(!globalThis.crypto?.subtle)throw new Error('edition-unavailable')
 const source=JSON.stringify([book.language,book.pages.map(({chapter,heading,text})=>[chapter,heading,text])])
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source)))
 return 'pages-sha256:'+Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
}
