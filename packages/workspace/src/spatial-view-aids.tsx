import {useEffect,useState} from 'react'
import type {CameraView,Vec} from './spatial-envelope'
import type {ViewAids} from './spatial-viewport'
import {scaleBar,shadings,type Shading,type ViewState} from './spatial-view-tools'
import {showMetres,unitName,type StudioLengthUnit} from './studio-properties'

const faces=[
 ['front','Спереди','Алды'],['back','Сзади','Арты'],['right','Справа','Оң'],['left','Слева','Сол'],['top','Сверху','Үсті'],['bottom','Снизу','Асты'],
] as const
const directionKeys:Partial<Record<CameraView,string>>={front:'1',right:'3',top:'7'}

/** Everything drawn over the scene that depends on the camera: the view cube,
 * the scale of the picture, the point under the cursor and the dimension label. */
export function SpatialViewAids({aids,language,view,unit,step,dimension,onView,onIsometric,shading,onShading}:{
 aids:React.RefObject<ViewAids|null>;language:'ru'|'kk';view:CameraView;unit:StudioLengthUnit
 step:string;dimension:string|null
 onView:(view:CameraView)=>void;onIsometric:()=>void;shading:Shading;onShading:(mode:Shading)=>void
}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const [camera,setCamera]=useState<ViewState|null>(null),[cursor,setCursor]=useState<Vec|null>(null)
 useEffect(()=>{
  aids.current={view:setCamera,cursor:setCursor}
  return ()=>{aids.current=null}
 },[aids])
 const number=new Intl.NumberFormat(language==='ru'?'ru-RU':'kk-KZ',{maximumFractionDigits:unit==='metre'?2:0,useGrouping:false})
 const unitLabel=unitName(unit,language),bar=camera&&scaleBar(camera.metresPerPixel,unit)
 const flat=view!=='perspective'
 return <>
  <div className="sp-cube" role="group" aria-label={t('Куб видов','Көрініс кубы')} data-sp-cube={view}>
   <div className="sp-cube-stage"><div className="sp-cube-body" style={{transform:camera?.cube}}>
    {faces.map(([id,ru,kk])=><button type="button" key={id} tabIndex={-1} data-sp-face={id} aria-pressed={view===id}
     title={t('Вид: ','Көрініс: ')+t(ru,kk)+(directionKeys[id]?' · Num '+directionKeys[id]:'')} onClick={()=>onView(id)}>{t(ru,kk)}</button>)}
   </div></div>
   <div className="sp-cube-actions">
    <button type="button" data-sp-isometric onClick={onIsometric} title={t('Изометрия: равный наклон ко всем осям','Изометрия: барлық оське бірдей көлбеу')}>{t('Изо','Изо')}</button>
    <button type="button" data-sp-projection aria-pressed={flat} onClick={()=>onView(flat?'perspective':'ortho')}
     title={t('Без перспективы: параллельные линии остаются параллельными · Num 5','Перспективасыз: параллель сызықтар параллель қалады · Num 5')}>{t('Орто','Орто')}</button>
    <select data-sp-shading value={shading} aria-label={t('Вид поверхностей','Беттердің көрінісі')} onChange={e=>onShading(e.target.value as Shading)}
     title={t('Как рисовать поверхности. Материалы проекта не меняются.','Беттерді қалай салу. Жоба материалдары өзгермейді.')}>
     {shadings.map((mode,i)=><option value={mode} key={mode}>{[t('Материал','Материал'),t('Сплошной','Тұтас'),t('Каркас','Қаңқа')][i]}</option>)}</select>
   </div>
  </div>
  {bar&&<div className="sp-scale" data-sp-scale={bar.metres} data-sp-scale-pixels={bar.pixels}
    title={flat?undefined:t('Масштаб верен в точке, на которую смотрит камера','Масштаб камера қарап тұрған нүктеде дұрыс')}>
   <i style={{width:bar.pixels}} aria-hidden="true"/><span>{number.format(bar.value)} {unitLabel}</span>
  </div>}
  <div className="sp-readings">
   {cursor&&<span data-sp-cursor={cursor.join(',')}>X {number.format(showMetres(cursor[0],unit))} · Z {number.format(showMetres(cursor[2],unit))} {unitLabel}</span>}
   <span data-sp-step-state>{step}</span>
  </div>
  {dimension&&camera?.measure&&<output className="sp-dimension" data-sp-dimension style={{left:camera.measure.x,top:camera.measure.y}}>{dimension}</output>}
 </>
}
