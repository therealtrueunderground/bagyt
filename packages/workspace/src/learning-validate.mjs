/** node packages/workspace/src/learning-validate.mjs path/to/course.json [...] */
import { open } from 'node:fs/promises';
import { parseCourse, courseMaxBytes } from './learning-course-schema.mjs';
const args=process.argv.slice(2);
if(!args.length||args.length>24){console.error('Usage: node learning-validate.mjs <course.json> [up to 24 files]');process.exitCode=2;}
const seen=new Set();
for(const path of args.slice(0,24)){
 let file;
 try {
  file=await open(path,'r');
  const info=await file.stat();
  if(!info.isFile()||info.size>courseMaxBytes)throw Error('package.size');
  const buf=Buffer.alloc(courseMaxBytes+1);
  let offset=0;
  while(offset<buf.length){
   const {bytesRead}=await file.read(buf,offset,buf.length-offset,offset);
   if(!bytesRead)break;
   offset+=bytesRead;
  }
  if(offset>courseMaxBytes)throw Error('package.size');
  const result=parseCourse(new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,offset)));
  if(!result.ok)throw Error(result.errors.join('; '));
  const ids=[result.data.course.id,...result.data.course.modules.flatMap(m=>m.lessons.map(v=>v.id))];
  if(ids.some(id=>seen.has(id))||ids.length!==new Set(ids).size)throw Error('catalog.duplicate-id');
  ids.forEach(id=>seen.add(id));
  console.log(path+': valid v'+result.data.version+' · '+result.data.editorial);
 } catch(e){console.error(path+': '+e.message);process.exitCode=1;}
 finally{await file?.close();}
}
