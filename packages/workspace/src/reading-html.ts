import {maxReadingChapters,readingLanguage} from './readingCore.ts'
import type {BookPackage} from './readingCore.ts'

export const maxReadingHtmlBytes=4*1024*1024
const nodeLimit=100000
const omitted=new Set(['head','title','meta','link','base','script','style','template','iframe','frameset','frame',
 'form','input','button','select','textarea','audio','video','object','embed','canvas','svg','math','noscript','nav'])
const blocks=new Set(['address','article','aside','blockquote','dd','details','div','dl','dt','figcaption','figure',
 'footer','header','hr','li','main','ol','p','pre','section','summary','table','tr','ul'])
const space=(text:string)=>text.replace(/[\t\n\f\r ]+/g,' ').trim()
const nodeText=(el:Element|null|undefined)=>space(el?.textContent??'')
const mount=(source:string)=>{
 const template=document.createElement('template')
 // Template contents belong to a document without a browsing context.
 // No imported nodes are adopted into the live document, now or at reopen.
 template.innerHTML=source
 return template.content
}

type HtmlExtract={
 title:string;author:string;language:string|undefined;chapters:BookPackage['chapters']
}
export function readingHtmlText(source:string,fallback:string):HtmlExtract{
 const fragment=mount(source)
 const title=nodeText(fragment.querySelector('title'))||nodeText(fragment.querySelector('h1'))||fallback
 const author=space(fragment.querySelector('meta[name="author" i]')?.getAttribute('content')??'')
 const lang=fragment.querySelector('meta[name="language" i]')?.getAttribute('content')
  ||fragment.querySelector('main[lang],article[lang]')?.getAttribute('lang')
 const root=fragment.querySelector('main')??fragment
 let heading=fallback||title,lines:string[]=[],nodes=0
 const chapters:BookPackage['chapters']=[]
 function flush(){
  const text=lines.join('').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim()
  lines=[]
  if(text){
   if(chapters.length>=maxReadingChapters)throw new Error('large')
   chapters.push({title:heading||title,text})
  }
 }
 // Iterative traversal with explicit block boundaries. It does not follow
 // links, inspect layout, retain attributes, or recursively walk deep markup.
 const stack:{node:Node;close?:string}[]=root.firstChild?[{node:root.firstChild}]:[]
 for(let item=stack.pop();item;item=stack.pop()){
  if(item.close){lines.push(item.close);continue}
  const node=item.node
  if(++nodes>nodeLimit)throw new Error('large')
  if(node.nextSibling)stack.push({node:node.nextSibling})
  if(node.nodeType===Node.TEXT_NODE){
   lines.push((node.nodeValue??'').replace(/[\t\n\f\r ]+/g,' '));continue
  }
  if(node.nodeType!==Node.ELEMENT_NODE)continue
  const el=node as Element,name=el.localName
  if(el.namespaceURI!=='http://www.w3.org/1999/xhtml'||omitted.has(name)||el.hasAttribute('hidden')||
    el.getAttribute('aria-hidden')==='true'||el.getAttribute('role')==='navigation')continue
  if(/^h[1-6]$/.test(name)){
   const section=nodeText(el)
   if(section){flush();heading=section}
   continue
  }
  if(name==='br'){lines.push('\n');continue}
  if(name==='pre'){
   lines.push('\n',(el.textContent??'').replace(/\r\n?/g,'\n'),'\n');continue
  }
  const cell=name==='td'||name==='th',nextCell=el.nextElementSibling?.localName
  const delimiter=blocks.has(name)?'\n':cell&&(nextCell==='td'||nextCell==='th')?' · ':''
  if(blocks.has(name))lines.push(name==='li'?'\n• ':'\n')
  if(delimiter)stack.push({node,close:delimiter})
  if(el.firstChild)stack.push({node:el.firstChild})
 }
 flush()
 return {title,author,language:readingLanguage(lang?.trim()),chapters}
}

export function readingEpubNav(source:string){
 const template=mount(source)
 const nav=Array.from(template.querySelectorAll('nav')).find(item=>
  (item.getAttribute('epub:type')??'').split(/\s+/).includes('toc')||item.getAttribute('role')==='doc-toc')
 if(!nav)return []
 return Array.from(nav.querySelectorAll('a[href]')).slice(0,maxReadingChapters).map(a=>({
  href:a.getAttribute('href')??'',title:nodeText(a),
 })).filter(item=>item.href&&item.title)
}
