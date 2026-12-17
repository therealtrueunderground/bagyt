import {isOriginalLessonVideo} from './learning-original-media.mjs';

const publishers=Object.freeze({
 'science.nasa.gov':'nasa','imagine.gsfc.nasa.gov':'nasa','svs.gsfc.nasa.gov':'nasa',
 'pubs.usgs.gov':'usgs','www.usgs.gov':'usgs',
 'www.nist.gov':'nist','www.itl.nist.gov':'nist','physics.nist.gov':'nist',
 'www.loc.gov':'loc','astro.unl.edu':'unl','www.w3.org':'w3c','ru.wikisource.org':'wikisource',
});
const bilingual=x=>!!x&&typeof x.ru==='string'&&typeof x.kk==='string'&&!!x.ru.trim()&&!!x.kk.trim();
const titled=x=>typeof x==='string'?x.trim().length>0:bilingual(x);
function safeURL(href){
 if(typeof href!=='string'||href.length>1500)return null;
 try{
  const u=new URL(href);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u:null;
 }catch{return null;}
}
export const linkedLessonSource=(title,href)=>({title,href,rights:'link-only'});

// Only these reviewed teaching references, not an entire new publisher domain.
const economicsPages=new Set([
 'https://www.stlouisfed.org/open-vault/2020/march/three-ways-think-like-an-economist',
 'https://www.stlouisfed.org/open-vault/2020/january/real-life-examples-opportunity-cost',
]);
export function readLessonCitation(value){
 const url=safeURL(value?.href);
 const publisher=url&&(economicsPages.has(url.href)?'stlouisfed':Object.hasOwn(publishers,url.hostname)?publishers[url.hostname]:null);
 if(!publisher||url.pathname==='/'||
  !titled(value.title)||value.rights!=='link-only')return null;
 if(value.credit!==undefined&&!bilingual(value.credit))return null;
 return {title:value.title,credit:value.credit,href:url.href,publisher,rights:'link-only'};
}

/** Only describe vetted metadata. It is not a live call to the provider or a general licence grant. */
export function readLessonMedia(video){
 if(isOriginalLessonVideo(video))return {kind:'original-local',source:video.asset,author:video.author};
 if(!video||typeof video.author!=='string'||!video.author.trim())return null;
 const page=safeURL(video.source);
 if(!page)return null;
 if(video.officialVideo){
  const file=safeURL(video.officialVideo),cc=safeURL(video.captionsEvidence),supplement=video.supplement;
  const extra=safeURL(supplement?.source),cover=safeURL(video.cover);
  const section=x=>x&&Number.isFinite(x.start)&&Number.isFinite(x.end)&&x.start>=0&&x.start<x.end&&bilingual(x.title);
  if(page.hostname!=='science.nasa.gov'||file?.hostname!=='assets.science.nasa.gov'||!file.pathname.endsWith('.mp4')||
   cc?.hostname!=='assets.science.nasa.gov'||!cc.pathname.endsWith('.vtt')||video.language!=='en'||
   !Array.isArray(video.excerpts)||!video.excerpts.length||video.excerpts.length>8||!video.excerpts.every(section)||
   !section(supplement)||!/^[-_\w]{11}$/.test(supplement.youtubeId)||extra?.hostname!=='science.nasa.gov'||cover?.hostname!=='svs.gsfc.nasa.gov')return null;
  return {kind:'official-stream',source:page.href,author:video.author,extra:extra.href,cover:cover.href};
 }
 if(page.hostname!=='www.usgs.gov'||video.status!=='frames_checked'||video.rights!=='Public Domain'||
  !/^[a-f0-9]{64}$/.test(video.sha256)||!(video.asset instanceof URL)||
  ![video.start,video.end,video.duration].every(Number.isFinite)||video.start<0||video.start>=video.end||
  video.end>video.duration||!bilingual(video.alternative))return null;
 return {kind:'public-domain-local',source:page.href,author:video.author,sha256:video.sha256};
}

export function lessonProvenance(lesson){
 const references=Array.isArray(lesson.sources)?lesson.sources.map(readLessonCitation):[null];
 const sources=references.filter(Boolean);
 const data=lesson.dataset?.origin;
 const required=lesson.dataset?.publishers;
 const basedOnReference=data==='reference-calculation'&&Array.isArray(required)&&required.length>0&&
  required.every(owner=>sources.some(s=>s.publisher===owner))&&sources.length===references.length;
 const declaredDataset=data==='classroom'||basedOnReference;
 const missingDataSource=(lesson.tasks.some(t=>t.kind==='numeric')||lesson.dataset!==undefined)&&!declaredDataset;
 const numericalStep=Boolean(lesson.steps?.some(s=>s.inputOrigin==='classroom'));
 const media=lesson.video?readLessonMedia(lesson.video):null;
 return {sources,missingSource:sources.length!==references.length||missingDataSource,
  data:basedOnReference?'reference-calculation':declaredDataset||numericalStep?'classroom':null,missingDataSource,
  media,missingMedia:Boolean(lesson.video)&&!media};
}
