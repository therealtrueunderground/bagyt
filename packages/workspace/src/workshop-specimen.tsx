import {useLayoutEffect,useRef} from 'react';
import {drawCover,height,width} from './print-canvas';
import {firstCover} from './print-model';

/** The real editor's initial artwork, with no project or storage side effects. */
export function WorkshopSpecimen({lang}:{lang:'ru'|'kk'}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useLayoutEffect(()=>{
  const context=canvas.current?.getContext('2d');
  if(context)drawCover(context,firstCover(lang));
 },[lang]);
 return <figure className="workshop-specimen">
  <canvas ref={canvas} width={width} height={height} role="img" data-workshop-specimen
   aria-label={lang==='ru'?'Обложка «Моя история» из редактора':'Редактордағы «Менің оқиғам» мұқабасы'}/>
  <figcaption>{lang==='ru'?'Образец из редактора':'Редактордағы үлгі'}</figcaption>
 </figure>;
}
