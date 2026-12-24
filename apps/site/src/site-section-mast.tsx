import {SnowField} from '../../../packages/workspace/src/winter';
import type {Language} from './links';

export function SiteSectionMast({lang,eyebrow,title,deck,destinations=[]}:{
 lang:Language;eyebrow:string;title:string;deck:string;destinations?:readonly {id:string;label:string}[];
}){
 return <header className="detail-mast wn-night" data-has-jumps={destinations.length>0||undefined}><SnowField most={70}/>
  <div className="page-heading"><p className="field-name">{eyebrow}</p><h1>{title}</h1></div>
  {destinations.length>0&&<nav className="detail-index" aria-label={lang==='ru'?'На этой странице':'Осы бетте'}>
   {destinations.map(({id,label})=><a key={id} href={'#'+id} data-detail-jump={id}>
    <span>{label}</span><span aria-hidden="true">↓</span>
   </a>)}
  </nav>}
  <p className="detail-deck">{deck}</p>
 </header>;
}
