import {readShelf,type Shelf} from './readingCore'

export const readingReceiptKey='bagyt.reading.receipt.v1'
const maxReceiptBytes=256*1024

/** Bounded, same-device copy of the last confirmed metadata, in a separate
 * store. Imported book bodies never pass through here. No implicit repair. */
export function readReadingReceipt():Shelf|null{
 try{
  const raw=localStorage.getItem(readingReceiptKey)
  if(!raw||raw.length>maxReceiptBytes||new TextEncoder().encode(raw).length>maxReceiptBytes)return null
  return readShelf(raw)
 }catch{return null}
}
export function writeReadingReceipt(value:Shelf):boolean{
 try{
  const raw=JSON.stringify(value)
  if(raw.length>maxReceiptBytes||new TextEncoder().encode(raw).length>maxReceiptBytes)return false
  if(localStorage.getItem(readingReceiptKey)!==raw)localStorage.setItem(readingReceiptKey,raw)
  return true
 }catch{return false}
}
