import {useEffect,useState} from 'react'
import type {Project} from '@bagyt/project-domain'
import {RETAINED_REVISIONS,type IndexedStore} from '@bagyt/project-store'
import {paintPlanPreview, type PlanCanvasProps} from '@bagyt/scene'
import {isGuide,type GuideLanguage} from './guide-model'
import {paintReadingPage} from './v1-family-reading'
import {validateLightArtifact,type Scene} from './light-model'
import {drawStage} from './light-canvas'

type Surface =
  | {kind:'plan'; project:PlanCanvasProps['project']}
  | {kind:'guide'; source:GuideLanguage; index:number; text:string}
  | {kind:'light'; scene:Scene}

export type Version = {revision:number;title:string;detail:string;surface?:Surface}

// A version uses its own committed bytes. Do not substitute the active editor,
// a My Path pin, a private cue or a draft for an unavailable historical frame.
export async function readVersions(reader:IndexedStore, head:number, lang:GuideLanguage,
  identify:(doc:Project)=>{work:string;data:unknown}):Promise<Version[]> {
  if(!await reader.load()||reader.revision!==head)throw new Error('Stale history')
  const versions:Version[]=[]
  const ru=lang==='ru'
  for(let n=head-1;n>0&&n>head-RETAINED_REVISIONS;n--){
    const doc=await reader.readRevision(n)
    if(!doc)continue
    const {work,data}=identify(doc)
    const row:Version={revision:n,title:doc.title,detail:''}
    if(work==='workshop'&&doc.v===1){
      row.detail=(ru?'Предметы: ':'Заттар: ')+doc.items.length+' · '+doc.room.width+' × '+doc.room.depth+' см'
      const {v,id,title,room,items}=doc
      row.surface={kind:'plan',project:{v,id,title,room,items}}
    }else if(work==='guide'&&isGuide(data)){
      const source=data.stops.some(s=>s[lang].trim())?lang:ru?'kk':'ru'
      const index=data.stops.findIndex(s=>s[source].trim())
      const text=data.stops[index]?.[source].trim()
      row.detail=(ru?'Остановки: ':'Аялдамалар: ')+data.stops.length
      if(text){
        row.detail+=' · '+source.toUpperCase()+' · '+Array.from(text).slice(0,60).join('')
        row.surface={kind:'guide',source,index,text}
      }
    }else if(work==='light'&&validateLightArtifact(data)){
      row.detail=(ru?'Фигуры: ':'Пішіндер: ')+data.scene.pieces.length+' · '+
        (ru?'Свет: ':'Жарық: ')+data.scene.lamp.x+', '+data.scene.lamp.y+' см'
      row.surface={kind:'light',scene:data.scene}
    }
    versions.push(row)
  }
  return versions
}

function raster(surface:Surface,ready:(blob:Blob|null)=>void) {
  const canvas=document.createElement('canvas')
  canvas.width=surface.kind==='guide'?960:640
  canvas.height=surface.kind==='guide'?560:360
  const ctx=canvas.getContext('2d')
  if(!ctx||ctx.isContextLost?.())return
  if(surface.kind==='guide')paintReadingPage(ctx,surface.source,surface.index,surface.text,0)
  else if(surface.kind==='light')drawStage(ctx,surface.scene,-1)
  else paintPlanPreview(ctx,surface.project)
  const small=document.createElement('canvas')
  small.width=320
  small.height=Math.round(320*canvas.height/canvas.width)
  const target=small.getContext('2d')
  if(!target||target.isContextLost?.()||ctx.isContextLost?.())return
  target.imageSmoothingQuality='high'
  target.drawImage(canvas,0,0,small.width,small.height)
  small.toBlob(ready,'image/png')
}

export function VersionPreview({surface}:{surface:Surface}) {
  const [image,setImage]=useState<{source:Surface;url:string}>()
  useEffect(()=>{
    let alive=true,url=''
    try{
      raster(surface,blob=>{
        if(!alive||!blob||blob.type!=='image/png'||!blob.size)return
        url=URL.createObjectURL(blob)
        setImage({source:surface,url})
      })
    }catch{ /* A blocked raster must not prevent copying the original. */ }
    return ()=>{alive=false;if(url)URL.revokeObjectURL(url)}
  },[surface])
  return image?.source===surface?<img src={image.url} alt="" data-version-preview={surface.kind}
    onError={()=>setImage(undefined)}/>:null
}
