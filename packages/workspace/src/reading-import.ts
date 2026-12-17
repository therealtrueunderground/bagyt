import {decodeReadingText,maxBookBytes,maxReadingChapters,parseBook,readingLanguage,unpack} from './readingCore.ts'
import type {BookPackage,ReadingImportMetadata,ReadingLocale} from './readingCore.ts'
import {maxReadingHtmlBytes,readingEpubNav,readingHtmlText} from './reading-html.ts'
import {readingZip} from './reading-zip.ts'

const epubOrigin='https://local-epub.invalid'
const containerNs='urn:oasis:names:tc:opendocument:xmlns:container'
const opfNs='http://www.idpf.org/2007/opf'
const dcNs='http://purl.org/dc/elements/1.1/'
const metadataLimit=512*1024
const textSuffix=/\.(?:html?|xhtml)$/i
type Imported={pack:BookPackage;metadata:ReadingImportMetadata}
function formatError():never{throw new Error('epub-structure')}
const titleFallback=(locale:ReadingLocale)=>locale==='kk'?'Кітап':'Книга'
const titleOf=(name:string,locale:ReadingLocale)=>name.replace(/\.[^.]+$/,'').trim()||titleFallback(locale)

function xml(markup:string,root:string,namespace:string):XMLDocument{
 // EPUB package metadata does not need external declarations. Reject
 // them; parse only the document from the selected ZIP entry.
 if(/<!\s*(?:doctype|entity)\b/i.test(markup))formatError()
 const document=new DOMParser().parseFromString(markup,'application/xml')
 if(document.documentElement.localName!==root||document.documentElement.namespaceURI!==namespace||
  document.getElementsByTagName('parsererror').length)formatError()
 return document
}

function epubPath(base:string,reference:string){
 if(!reference||/^(?:[a-z][a-z\d+.-]*:|\/)|[\\\u0000-\u001f\u007f]/i.test(reference))return undefined
 try{
  const url=new URL(reference,epubOrigin+'/'+base.split('/').map(encodeURIComponent).join('/'))
  const decoded=decodeURIComponent(url.pathname.slice(1))
  if(url.origin!==epubOrigin||!decoded||decoded.includes('\\')||
   decoded.split('/').some(part=>!part||part==='.'||part==='..'))return undefined
  return decoded
 }catch{return undefined}
}

async function importEpub(name:string,bytes:Uint8Array,locale:ReadingLocale):Promise<Imported>{
 const archive=readingZip(bytes,maxBookBytes)
 archive.checkEpubMime()
 if(archive.has('META-INF/encryption.xml')||archive.has('META-INF/rights.xml'))throw new Error('epub-protected')
 const read=async(path:string,limit:number)=>decodeReadingText(await archive.extract(path,limit),limit)
 if(await read('mimetype',32)!=='application/epub+zip')formatError()
 const container=xml(await read('META-INF/container.xml',metadataLimit),'container',containerNs)
 const roots=Array.from(container.getElementsByTagNameNS(containerNs,'rootfile'))
 const opf=roots[0]?.getAttribute('full-path')??''
 // Use the default rendition, as declared by the container. No guessing
 // another OPF after failure, which could silently change the edition.
 if(!opf||roots[0]?.getAttribute('media-type')!=='application/oebps-package+xml'||!archive.has(opf))formatError()
 const packageDoc=xml(await read(opf,metadataLimit),'package',opfNs)
 const version=packageDoc.documentElement.getAttribute('version')??''
 if(version!=='2.0'&&version!=='3.0')formatError()
 const metadata=packageDoc.getElementsByTagNameNS(opfNs,'metadata')[0]
 const spine=packageDoc.getElementsByTagNameNS(opfNs,'spine')[0]
 const manifest=packageDoc.getElementsByTagNameNS(opfNs,'manifest')[0]
 if(!metadata||!manifest||!spine)return formatError()
 if(Array.from(metadata.getElementsByTagNameNS(opfNs,'meta')).some(item=>
   item.getAttribute('property')==='rendition:layout'&&item.textContent?.trim()==='pre-paginated'))throw new Error('epub-layout')
 const field=(name:string)=>metadata.getElementsByTagNameNS(dcNs,name)[0]?.textContent?.trim()??''
 const title=field('title')||titleOf(name,locale),author=field('creator')
 const language=readingLanguage(field('language'))??locale
 const entries=new Map<string,Element>()
 for(const item of Array.from(manifest.getElementsByTagNameNS(opfNs,'item'))){
  const id=item.getAttribute('id')??''
  if(!id||entries.has(id))formatError()
  entries.set(id,item)
 }
 const referenced=Array.from(spine.getElementsByTagNameNS(opfNs,'itemref'))
 if(!referenced.length||referenced.length>maxReadingChapters)formatError()
 const names=new Map<string,string>()
 const navigation=Array.from(entries.values()).find(item=>
  (item.getAttribute('properties')??'').split(/\s+/).includes('nav'))
 if(navigation){
  const path=epubPath(opf,navigation.getAttribute('href')??'')
  if(!path||!archive.has(path))formatError()
  for(const link of readingEpubNav(await read(path,maxReadingHtmlBytes))){
   const doc=epubPath(path,link.href)
   if(doc&&!names.has(doc))names.set(doc,link.title)
  }
 }else if(spine.hasAttribute('toc')){
  const ncx=entries.get(spine.getAttribute('toc')??'')
  if(!ncx)formatError()
  const path=epubPath(opf,ncx?.getAttribute('href')??'')
  if(!path||!archive.has(path))return formatError()
  const doc=xml(await read(path,metadataLimit),'ncx','http://www.daisy.org/z3986/2005/ncx/')
  for(const point of Array.from(doc.getElementsByTagName('navPoint'))){
   const label=Array.from(point.children).find(el=>el.localName==='navLabel')?.textContent?.trim()
   const src=Array.from(point.children).find(el=>el.localName==='content')?.getAttribute('src')
   const target=src?epubPath(path,src):undefined
   if(target&&label&&!names.has(target))names.set(target,label)
  }
 }
 const chapters:BookPackage['chapters']=[]
 const seen=new Set<string>()
 let textlessParts=0
 for(const ref of referenced){
  const props=(ref.getAttribute('properties')??'').split(/\s+/)
  if(props.includes('rendition:layout-pre-paginated'))throw new Error('epub-layout')
  const item=entries.get(ref.getAttribute('idref')??'')
  const href=epubPath(opf,item?.getAttribute('href')??'')
  if(!item||!href||!archive.has(href))throw new Error('epub-missing-text')
  if(seen.has(href))formatError()
  seen.add(href)
  const mediaType=item.getAttribute('media-type')
  if(mediaType!=='application/xhtml+xml'&&mediaType!=='text/html')throw new Error('epub-layout')
  const label=names.get(href)
  const fallback=label||((locale==='kk'?'Тарау ':'Глава ')+(seen.size))
  const extracted=readingHtmlText(await read(href,maxReadingHtmlBytes),fallback)
  if(!extracted.chapters.length){textlessParts++;continue}
  if(label)extracted.chapters[0]!.title=label
  chapters.push(...extracted.chapters)
  if(chapters.length>maxReadingChapters)throw new Error('large')
 }
 if(!chapters.length)throw new Error('blank')
 return {pack:unpack({format:'bagyt.reading/1',title,author,language,chapters}),
  metadata:{localFormat:'epub',...(textlessParts?{textlessParts}:{})}}
}

export async function importReadingText(name:string,bytes:Uint8Array,locale:ReadingLocale):Promise<Imported>{
 if(bytes.byteLength>maxBookBytes)throw new Error('large')
 if(/\.pdf$/i.test(name))throw new Error('pdf-format')
 if(/\.epub$/i.test(name))return importEpub(name,bytes,locale)
 if(textSuffix.test(name)){
  const fallback=titleOf(name,locale)
  const {title,author,language,chapters}=readingHtmlText(decodeReadingText(bytes,maxReadingHtmlBytes),fallback)
  if(!chapters.length)throw new Error('blank')
  return {pack:unpack({format:'bagyt.reading/1',title,author,language:language??locale,chapters}),metadata:{localFormat:'html'}}
 }
 return {pack:parseBook(name,bytes,locale),metadata:{}}
}
