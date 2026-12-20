import {useId,useRef,useState} from 'react';
import type {PointerEvent} from 'react';
import {readCircle,evaluateCircle} from './intelligence-experiments';
import type {CircleSettings} from './intelligence-experiments';
import {circleProperties,studioAmount,studioDisplayNumber} from './studio-properties';
import {StudioMeasurement} from './studio-inspector';

export function IntelligenceCircle({language,value,change}:{language:'ru'|'kk';value:CircleSettings;change:(v:CircleSettings)=>void}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk;
 const f=(v:number)=>new Intl.NumberFormat(language==='ru'?'ru-RU':'kk-KZ',{maximumFractionDigits:6,useGrouping:false}).format(v);
 const c=evaluateCircle(value), svg=useRef<SVGSVGElement>(null), field=useRef<HTMLInputElement>(null), id=useId();
 const [draft,setDraft]=useState<string|null>(null),[badInput,setBadInput]=useState(false);
 const clearDraft=()=>{setDraft(null);setBadInput(false);};
 const unit=value.unit==='deg'?'degree':'radian';
 const theta=studioDisplayNumber(value.angle,'degree',unit)!;
 const inputLimit=studioDisplayNumber(circleProperties.angle.max,'degree',unit)!;
 const invalidAngle=badInput||draft!==null&&draft!==''&&(!Number.isFinite(Number(draft))||Math.abs(Number(draft))>inputLimit);
 const aliased=Math.abs(value.angle)>360,sliderAngle=aliased?value.angle%360:value.angle;
 const x2=150+102*c.cos,y2=150-102*c.sin;
 function drag(event:PointerEvent<SVGSVGElement>){
  if(!svg.current)return;
  const m=svg.current.getScreenCTM();
  if(!m)return;
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(m.inverse());
  const x=point.x-150,y=150-point.y;
  if(Math.hypot(x,y)<9)return;
  let a=Math.atan2(y,x)*180/Math.PI;if(a<0)a+=360;
  clearDraft();change(readCircle({...value,angle:Math.round(a*10)/10}));
 }
 return <div className="int-grid" data-int-circle>
  <div className="int-stage">
   <h2>{t('Угол и координаты на окружности','Шеңбердегі бұрыш пен координаттар')}</h2>
   <figure className="int-circle-figure"><svg ref={svg} data-int-circle-graph viewBox="0 0 300 300" className="int-circle-graph" role="img"
    aria-label={t('Окружность, вектор и перпендикулярные проекции','Шеңбер, вектор және перпендикуляр проекциялар')}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e)}}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))drag(e);}}>
    <circle cx="150" cy="150" r="102" fill="none" stroke="var(--int-circle-axis)" strokeWidth="1.4"/>
    <path d="M24 150H275 M150 275V24" fill="none" stroke="var(--int-circle-axis)"/>
    <text x="270" y="142">x</text><text x="157" y="30">y</text>
    <path d={'M150 150H'+x2+' V'+y2} fill="none" stroke="var(--int-circle-projection)" strokeWidth="2.3" strokeDasharray="5 4"/>
    <path d={'M150 150L'+x2+' '+y2} fill="none" stroke="var(--int-circle-ray)" strokeWidth="3"/>
    <circle cx={x2} cy={y2} r="8" fill="var(--int-circle-ray)" stroke="var(--int-circle-paper)" strokeWidth="2"/>
    <text x="176" y="168" fill="currentColor">θ</text>
   </svg><figcaption>{t('Сплошная линия — вектор, пунктир — его проекции.','Тұтас сызық — вектор, үзік сызық — оның проекциялары.')}</figcaption></figure>
   <dl className="int-metrics">
    <div><dt>cos θ</dt><dd data-int-circle-cos>{f(c.cos)}</dd></div>
    <div><dt>sin θ</dt><dd data-int-circle-sin>{f(c.sin)}</dd></div>
    <div><dt>tan θ</dt><dd data-int-circle-tan>{c.tan===null?'—':f(c.tan)}</dd></div>
   </dl>
   <p data-int-circle-xy>{t('Координаты','Координаттар')}: (x; y) = ({f(c.x)}; {f(c.y)}) {t('условных ед.','шартты бірлік')}</p>
   {c.tan===null&&<p className="studio-feedback" role="status" data-int-circle-undefined>{t('Тангенс не определён: cos θ = 0, делить на ноль нельзя.','Тангенс анықталмаған: cos θ = 0, нөлге бөлуге болмайды.')}</p>}
   <p className="int-muted">{t('На рисунке радиус нормирован; числовые координаты умножаются на введённый радиус. Это геометрия, не физический прибор.','Суретте радиус қалыпқа келтірілген; сандық координаттар енгізілген радиусқа көбейтіледі. Бұл геометрия, физикалық аспап емес.')}</p>
  </div>
  <aside className="int-panel">
   <label>{t('Угловая единица','Бұрыш бірлігі')} <select data-int-circle-unit value={value.unit} onChange={e=>{
    clearDraft();change({...value,unit:e.target.value==='rad'?'rad':'deg'});
   }}><option value="deg">{t('Градусы','Градус')}</option><option value="rad">{t('Радианы','Радиан')}</option></select></label>
   <label>{t('Угол θ','θ бұрышы')} <input ref={field} type="number" step="any" min={-inputLimit} max={inputLimit} data-int-circle-angle data-studio-unit={unit}
    aria-invalid={invalidAngle||undefined} aria-describedby={id+(invalidAngle?'-error':'-limits')} value={draft??theta}
    onChange={e=>{const input=e.currentTarget;setDraft(input.value);setBadInput(input.validity.badInput);
     const n=input.valueAsNumber;if(Number.isFinite(n)&&Math.abs(n)<=inputLimit){
      const degrees=studioDisplayNumber(n,unit,'degree');
      if(studioAmount(degrees,circleProperties.angle))change({...value,angle:degrees});
     }
    }} onBlur={()=>{if(!invalidAngle)clearDraft();}}/></label>
   {invalidAngle&&<div id={id+'-error'} data-int-circle-input-error className="studio-feedback" data-studio-state="error" role="status">
    <p>{t('Угол не принят. Диапазон:','Бұрыш жарамсыз. Аралық:')} ±{f(inputLimit)}{value.unit==='rad'?' рад':'°'}.</p>
    <button type="button" data-int-circle-recover onClick={()=>{clearDraft();field.current?.focus();}}>{t('Вернуть угол','Бұрышты қайтару')}</button>
   </div>}
   <label>{t('Угол, ползунок в градусах','Бұрыш сырғытпасы, градус')} <input type="range" data-int-circle-slider min={-360} max={360} step=".1"
    value={sliderAngle} aria-describedby={id+(aliased?'-alias':'-limits')}
    onChange={e=>{clearDraft();change({...value,angle:e.currentTarget.valueAsNumber});}}/></label>
   {aliased&&<p className="studio-feedback" id={id+'-alias'} data-int-circle-equivalent>
    {t('На ползунке ','Сырғытпада ')}<strong>{f(sliderAngle)}°</strong> {t('— то же направление. Полный угол:','— сол бағыт. Толық бұрыш:')} {f(value.angle)}°.
   </p>}
   <label>{t('Радиус r, условные ед.','r радиусы, шартты бірлік')} <input type="range" data-int-circle-radius data-studio-unit={circleProperties.radius.unit} min={circleProperties.radius.min} max={circleProperties.radius.max} step={circleProperties.radius.step}
    value={value.radius} onChange={e=>change({...value,radius:e.currentTarget.valueAsNumber})}/><output>{f(value.radius)}</output></label>
   <p data-int-circle-conversion>θ = <StudioMeasurement language={language} values={[value.angle]} source={circleProperties.angle.unit}/> = <StudioMeasurement language={language} values={[value.angle]} source={circleProperties.angle.unit} display="radian"/></p>
   <div className="int-tools">{[0,30,45,90,180,270].map(angle=><button key={angle} type="button" data-int-circle-at={angle}
    onClick={()=>{clearDraft();change({...value,angle});}}>{angle}°</button>)}</div>
   <p>{t('x = r cos θ, y = r sin θ. Ось x направлена вправо, y вверх, положительный угол — против часовой стрелки.','x = r cos θ, y = r sin θ. x осі оңға, y жоғары бағытталған, оң бұрыш сағат тіліне қарсы.')}</p>
   <p id={id+'-limits'} className="int-muted">{t('Числовое поле: ±3600° (±20π рад); ползунок — ±360°. Тангенс не показывается в численно неустойчивой близости к 90° + 180°k.','Сандық өріс: ±3600° (±20π рад); сырғытпа — ±360°. Тангенс 90° + 180°k маңындағы сандық тұрақсыз аймақта көрсетілмейді.')}</p>
  </aside>
 </div>;
}
