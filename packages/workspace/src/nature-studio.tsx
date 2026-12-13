import {useEffect,useRef,useState} from 'react';
import {atlasLimits,blankObservation,compareLeaves,initialAtlas,isAtlas,traitNames,traits} from './nature-model';
import type {Atlas,Observation} from './nature-model';
import {natureLabels} from './nature-copy';
import {drawLeaf} from './nature-canvas';
import './nature-studio.css';

type Props={
  lang:'ru'|'kk'; mode:'guided'|'compare'|'studio'; artifact:unknown;
  mobile?:boolean;
  save:(value:unknown)=>boolean; setDirty:(v:boolean)=>void;
};
function Plate({page,lang}:{page:Observation;lang:Props['lang']}){
  const ref=useRef<HTMLCanvasElement>(null);
  const t=natureLabels[lang];
  const {shape,edge,veins}=page;
  useEffect(()=>{
    if(ref.current) drawLeaf(ref.current,page);
  },[shape,edge,veins]);
  return <canvas data-nature-canvas ref={ref} width={640} height={520} role="img"
    aria-label={traitNames.map(key=>t[key]+': '+t[page[key]]).join('. ')}/>;
}

export function NatureStudio({lang,mode,artifact,save,setDirty,mobile=false}:Props) {
  const t=natureLabels[lang];
  const [draft,setDraft]=useState<{base:unknown;value:Atlas}|null>(null);
  const [index,setIndex]=useState(0);
  const [peer,setPeer]=useState(1);
  const [confirm,setConfirm]=useState<'discard'|'remove'|null>(null);
  const [failed,setFailed]=useState(false);
  const [compare,setCompare]=useState(false);
  const [panel,setPanel]=useState<'observe'|'pair'|'notes'>('observe');
  const [feature,setFeature]=useState<typeof traitNames[number]>('shape');
  const titleInput=useRef<HTMLInputElement>(null);
  const compareHeading=useRef<HTMLHeadingElement>(null);
  const guided=mode==='guided';
  const labels=lang==='ru'
    ?{observe:'Признаки',pair:'Сравнить',notes:'Записи',field:'Сравни два листа, не срывая их.'}
    :{observe:'Белгілер',pair:'Салыстыру',notes:'Жазбалар',field:'Екі жапырақты жұлмай салыстыр.'};
  const selectedPage=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(mobile)selectedPage.current?.scrollIntoView({inline:'nearest',block:'nearest'});
  },[mobile,index]);
  useEffect(()=>{
    if(guided && compare) compareHeading.current?.focus();
  },[guided,compare]);
  const stored=artifact===undefined?initialAtlas():isAtlas(artifact)?artifact:null;
  const atlas=draft?.value??stored;
  if(!atlas) return <p className="nature-studio" role="alert" data-nature-unsupported>{t.unsupported}</p>;
  const changed=!!draft && (!stored || (draft.base!==artifact && JSON.stringify(draft.base)!==JSON.stringify(artifact)));
  const invalid=!!draft&&!isAtlas(draft.value);
  const {pages}=atlas;
  const active=Math.min(index,pages.length-1);
  const other=peer!==active && pages[peer]?peer:active===0?1:0;
  const page=pages[active]!;
  const pair=pages[other];
  const rows=pair?compareLeaves(page,pair):[];
  const known=rows.filter(r=>r.result!=='missing').length;
  const showPair=!!pair && (mobile?panel==='pair':!guided || compare);
  const name=(p:Observation,i:number)=>p.title.trim()||t.page+' '+(i+1);
  function edit(value:Atlas){
    setFailed(false);setConfirm(null);
    setDraft({base:draft?draft.base:artifact,value});setDirty(true);
  }
  function patch(change:Partial<Observation>){
    edit({v:1,pages:pages.map((p,i)=>i===active?{...p,...change}:p)});
  }
  function select(i:number) {
    setConfirm(null);
    if(i===other) setPeer(active);
    setIndex(i);
  }
  function add() {
    if(pages.length>=atlasLimits.pages) return;
    edit({v:1,pages:[...pages,blankObservation()]});
    setIndex(pages.length);setPeer(active);setCompare(false);
    if(mobile){setPanel('observe');setFeature('shape');}
    else titleInput.current?.focus();
  }
  function reset(){
    setFailed(false);setConfirm(null);setDraft(null);setDirty(false);
  }
  function commit(){
    if(!draft || changed || invalid) return;
    if(!save(draft.value)){setFailed(true);return;}
    reset();
  }
  function approve(){
    if(confirm==='remove' && pages.length>1){
      const rest=pages.filter((_,i)=>i!==active);
      edit({v:1,pages:rest});
      const next=Math.min(active,rest.length-1);
      setIndex(next);setPeer(next===0?1:0);
    }else if(confirm==='discard'){
      reset();setIndex(0);setPeer(1);
    }
    setCompare(false);
    if(mobile){setPanel('observe');setFeature('shape');}
    else titleInput.current?.focus();
  }
  const addPage=<button type="button" data-nature-add className="btn solid" disabled={pages.length>=atlasLimits.pages} onClick={add}>{t.add}</button>;
  return <section className="nature-studio" data-mode={mode} data-nature-phone={mobile||undefined}>
    <header>
      <p className="kicker">{t.kicker}</p>
      {mobile?<div className="field-heading"><h1>{labels[panel]}</h1>{addPage}</div>:<h1>{t.name}</h1>}
      <p>{mobile&&guided?labels.field:t[mode]}</p>
    </header>
    <div className="nature-pages" role="group" aria-label={t.pages}>
      {pages.map((p,i)=><button type="button" key={i} data-nature-page={i} aria-pressed={active===i} ref={i===active?selectedPage:null}
        onClick={()=>select(i)} className="btn secondary">{i+1} · {p.title.trim()||t[p.source]}</button>)}
      {!mobile&&addPage}
    </div>
    {pages.length>=atlasLimits.pages&&<p>{t.limit}</p>}
    {mobile&&<div className="field-switch" role="group" aria-label={t.name}>
      {(['observe','pair','notes'] as const).map(key=><button key={key} type="button"
        data-field-panel={key} aria-pressed={panel===key} disabled={key==='pair'&&!pair}
        onClick={()=>{setPanel(key);setConfirm(null);}}>{labels[key]}</button>)}
    </div>}
    <div className="nature-spread">
      {(!mobile||panel!=='pair')&&<article className="nature-sheet">
        <div className="nature-identity">
          <span>{t[page.source]} · {active+1}/{pages.length}</span>
          <button type="button" className="btn plain" data-nature-remove disabled={pages.length<=1}
            onClick={()=>setConfirm('remove')}>{t.remove}</button>
        </div>
        {confirm==='remove'&&<div className="nature-check" role="group" aria-label={t.askRemove}>
          <b>{t.askRemove}</b>
          <button type="button" className="btn secondary" onClick={approve}>{t.yes}</button>
          <button type="button" className="btn solid" onClick={()=>setConfirm(null)}>{t.cancel}</button>
        </div>}
        {(!mobile||panel==='notes')&&<label>{t.title}
          <input ref={titleInput} data-nature-title maxLength={atlasLimits.title} value={page.title}
            placeholder={t.example} autoComplete="off" onChange={e=>patch({title:e.target.value})}/>
        </label>}
        {(!mobile||panel==='observe')&&<div className="nature-compose">
          <figure>
            <Plate page={page} lang={lang}/>
            <figcaption>{t.picture}</figcaption>
          </figure>
          {mobile?<div className="field-palette">
            {guided&&<div className="field-switch" role="group" aria-label={labels.observe}>
              {traitNames.map(key=><button key={key} type="button" aria-pressed={feature===key}
                onClick={()=>setFeature(key)}>{t[key]}</button>)}
            </div>}
            {traitNames.map(key=>(!guided||key===feature)&&<fieldset key={key} data-field-trait={key}>
              <legend>{t[key]}</legend>
              {traits[key].map(v=><label key={v}>
                <input type="radio" name={'trait-'+key} value={v} checked={page[key]===v}
                  onChange={()=>patch({[key]:v})}/>
                <span>{t[v]}</span>
              </label>)}
            </fieldset>)}
          </div>:<div className="nature-traits">
            {traitNames.map(key=><label key={key}>{t[key]}
              <select data-nature-shape={key==='shape'?'':undefined} data-nature-trait={key} value={page[key]}
                onChange={e=>patch({[key]:e.target.value})}>
                {traits[key].map(v=><option key={v} value={v}>{t[v]}</option>)}
              </select>
            </label>)}
          </div>}
        </div>}
        {page.source==='model' && <p className="nature-hint">{t.source}</p>}
        {(!mobile||panel==='notes')&&<><label>{t.evidence}
          <textarea data-nature-evidence maxLength={atlasLimits.evidence} rows={mode==='studio'?4:2}
            value={page.evidence} onChange={e=>patch({evidence:e.target.value})}/>
        </label>
        <small>{t.private}</small>
        <label>{mode==='studio'?t.next:t.note}
          <textarea data-nature-note maxLength={atlasLimits.note} rows={mode==='studio'?4:2}
            value={page.note} onChange={e=>patch({note:e.target.value})}/>
        </label></>}
        {!mobile && guided && pair && <button type="button" className="btn solid" data-nature-compare aria-expanded={compare}
          onClick={()=>setCompare(!compare)}>{compare?t.back:t.show}</button>}
      </article>}
      {showPair && <aside className="nature-pair">
        <h2 ref={compareHeading} tabIndex={-1}>{t.match}</h2>
        <label>{t.versus}
          <select data-nature-peer value={other} onChange={e=>setPeer(Number(e.target.value))}>
            {pages.map((p,i)=>i!==active&&<option key={i} value={i}>{i+1} · {name(p,i)}</option>)}
          </select>
        </label>
        <div className="nature-duo">
          {[page,pair].map((p,n)=><figure key={n}>
            <Plate page={p} lang={lang}/>
            <figcaption>{name(p,n===0?active:other)}</figcaption>
          </figure>)}
        </div>
        <div aria-live="polite" data-nature-results>
          {rows.map(row=><div key={row.trait} className="nature-result" data-result={row.result}>
            <b>{t[row.trait]}</b><strong>{t[row.result]}</strong>
            <span>{t[row.left]} · {t[row.right]}</span>
          </div>)}
          {!known?<p>{t.none}</p>:!guided&&<p>{t.count}: {known}/{rows.length}</p>}
        </div>
        {mobile&&mode==='studio'&&page.evidence.trim()&&<blockquote>{name(page,active)}: {page.evidence}</blockquote>}
        {mode==='studio' && pair.evidence.trim() && <blockquote>{mobile&&name(pair,other)+': '}{pair.evidence}</blockquote>}
        {(page.source==='model'||pair.source==='model') && <small>{t.mixed}</small>}
        <p className="nature-hint">{t.caution}</p>
        {!mobile && guided && <button type="button" className="btn secondary" data-nature-back
          onClick={()=>{setCompare(false);titleInput.current?.focus();}}>{t.back}</button>}
      </aside>}
      {!pair && <p>{t.other}</p>}
    </div>
    <div className="nature-save">
      <button type="button" className="btn solid" data-nature-save disabled={!draft||changed||invalid} onClick={commit}>{t.save}</button>
      {draft && <button type="button" className="btn secondary" onClick={()=>setConfirm('discard')}>{t.discard}</button>}
      {draft && <span role={changed||invalid||failed?'alert':'status'}>{changed?t.conflict:invalid?t.invalid:failed?t.failed:t.dirty}</span>}
      {confirm==='discard'&&<div className="nature-check" role="group" aria-label={t.askDiscard}>
        <b>{t.askDiscard}</b>
        <button type="button" className="btn secondary" onClick={approve}>{t.yes}</button>
        <button type="button" className="btn solid" onClick={()=>setConfirm(null)}>{t.cancel}</button>
      </div>}
    </div>
    <p className="nature-field">{t.tip}</p>
  </section>;
}
