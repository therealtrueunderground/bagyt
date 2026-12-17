/** Small, bounded, read-only ZIP entry reader for local text EPUBs.
 * No file paths are written to a filesystem and no entries are executed. */
const entryLimit=2048
const zipEnd=0x06054b50
const central=0x02014b50
const local=0x04034b50
type Entry={name:string;offset:number;flag:number;method:number;packed:number;size:number;crc:number}
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 let value=i
 for(let j=0;j<8;j++)value=(value>>>1)^(value&1?0xedb88320:0)
 return value
})
function crc32(data:Uint8Array){
 let crc=0xffffffff
 for(const item of data)crc=(crc>>>8)^(crcTable[(crc^item)&255]??0)
 return (crc^0xffffffff)>>>0
}
function zipError():never{throw new Error('epub-archive')}
function entryName(data:Uint8Array){
 let text:string
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(data)}
 catch{zipError()}
 if(!text||/^[\/]|[\\\u0000-\u001f\u007f]/u.test(text)||
   text.replace(/\/$/,'').split('/').some(part=>!part||part==='.'||part==='..'))zipError()
 return text
}

export function readingZip(bytes:Uint8Array,maxExpanded:number){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const u16=(at:number)=>dv.getUint16(at,true)
 const u32=(at:number)=>dv.getUint32(at,true)
 let end=-1
 for(let at=bytes.byteLength-22;at>=Math.max(0,bytes.byteLength-65557);at--){
  if(u32(at)===zipEnd&&at+22+u16(at+20)===bytes.byteLength){end=at;break}
 }
 if(end<0)zipError()
 const total=u16(end+10),start=u32(end+16),centralSize=u32(end+12)
 if(u16(end+4)!==0||u16(end+6)!==0||u16(end+8)!==total||!total||total>entryLimit||start+centralSize!==end)zipError()
 const files=new Map<string,Entry>()
 let at=start
 for(let i=0;i<total;i++){
  if(at+46>end||u32(at)!==central||u16(at+34)!==0)zipError()
  const length=u16(at+28),stop=at+46+length,next=stop+u16(at+30)+u16(at+32)
  if(next>end)zipError()
  const name=entryName(bytes.subarray(at+46,stop)),flag=u16(at+8)
  if(flag&1)throw new Error('epub-protected')
  const record:Entry={name,flag,method:u16(at+10),crc:u32(at+16),packed:u32(at+20),size:u32(at+24),offset:u32(at+42)}
  if(record.offset>=start||files.has(name)||record.size===0xffffffff||record.packed===0xffffffff)zipError()
  files.set(name,record)
  at=next
 }
 if(at!==end)zipError()
 const has=(name:string)=>files.has(name)
 function checkEpubMime():void{
  const item=files.get('mimetype')
  if(!item||item.offset!==0||item.method!==0||item.size!==20||item.packed!==20||start<30||u16(28)!==0)zipError()
 }
 let consumed=0
 async function extract(name:string,entryLimit:number):Promise<Uint8Array>{
  const item=files.get(name)
  if(!item||name.endsWith('/'))throw new Error('epub-missing-text')
  if(item.size>entryLimit||item.size+consumed>maxExpanded)throw new Error('large')
  const offset=item.offset
  if(offset+30>start||u32(offset)!==local||u16(offset+6)!==item.flag||u16(offset+8)!==item.method)zipError()
  const nameEnd=offset+30+u16(offset+26),startData=nameEnd+u16(offset+28),endData=startData+item.packed
  if(endData>start||entryName(bytes.subarray(offset+30,nameEnd))!==item.name)zipError()
  const payload=bytes.subarray(startData,endData)
  let data:Uint8Array
  if(item.method===0){data=payload}
  else if(item.method===8){
   let inflate:DecompressionStream
   try{inflate=new DecompressionStream('deflate-raw')}
   catch{throw new Error('epub-runtime')}
   data=new Uint8Array(item.size)
   const archiveChunk=new Uint8Array(payload)
   const reader=new Blob([archiveChunk]).stream().pipeThrough(inflate).getReader()
   let used=0
   try{
    for(;;){
     const part=await reader.read()
     if(part.done)break
     if(used+part.value.byteLength>item.size){await reader.cancel();zipError()}
     data.set(part.value,used);used+=part.value.byteLength
    }
   }catch{zipError()}
   finally{reader.releaseLock()}
   if(used!==item.size)zipError()
  }else throw new Error('epub-compression')
  if(data.byteLength!==item.size||crc32(data)!==item.crc)zipError()
  consumed+=data.byteLength
  return data
 }
 return {has,checkEpubMime,extract}
}
