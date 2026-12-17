import {trackNames} from './readingCore.ts'
import type {BookInfo,Track,ReadingLocale} from './readingCore.ts'

const folded=(value:string)=>value.normalize('NFKC').toLowerCase().replaceAll('ё','е')
const terms=(value:string)=>folded(value.trim().slice(0,120)).split(/\s+/u).filter(Boolean)

export function readingShelfItems(
 books:readonly BookInfo[], track:Track|'all', query:string, locale:ReadingLocale, recent?:string
):BookInfo[]{
 const words=terms(query)
 return books.filter(book=>{
  if(track!=='all'&&book.track!==track)return false
  const fields=[book.title,book.author,trackNames[book.track][locale==='kk'?1:0]].map(folded)
  return words.every(word=>fields.some(text=>text.includes(word)))
 }).sort((a,b)=>Number(b.id===recent)-Number(a.id===recent))
}

export type ReaderChapter={index:number;heading:string}
const roman=/^[ivxlcdm]{1,8}$/u
export function readingChapterItems(
 entries:readonly ReaderChapter[], page:number, query:string, limit=24
){
 const wordList=terms(query)
 let active=0
 for(let i=1;i<entries.length&&entries[i]!.index<=page;i++)active=i
 const list=entries.map((entry,ordinal)=>({...entry,ordinal:ordinal+1,current:ordinal===active}))
 let found:typeof list
 if(!wordList.length){
  const start=Math.max(0,Math.min(active-2,list.length-5))
  found=list.slice(start,start+5)
 }else if(wordList.length===1&&/^\d{1,4}$/u.test(wordList[0]!)){
  found=list.filter(entry=>entry.ordinal===Number(wordList[0]))
 }else{
  found=list.filter(entry=>{
   const heading=folded(entry.heading)
   const labels:readonly string[]=heading.match(/[\p{L}\p{N}]+/gu)??[]
   return wordList.every(term=>roman.test(term)?labels.includes(term):heading.includes(term))
  })
 }
 const cap=Math.max(1,Math.min(24,limit))
 return {entries:found.slice(0,cap),matches:found.length,chapterCount:entries.length,filtered:wordList.length>0}
}
