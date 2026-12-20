import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import IntelligenceWorkspace from '../packages/workspace/src/intelligence-workspace';
import {decodeIntelligenceProject,emptyIntelligence} from '../packages/workspace/src/intelligence-domain';
const params=new URLSearchParams(location.search);
function App(){
 const [initial,setInitial]=useState(()=>{const s=localStorage.getItem('int-fixture');return s?decodeIntelligenceProject(JSON.parse(s)):emptyIntelligence()});
 const [status,S]=useState('idle');const [language,L]=useState<'ru'|'kk'>(params.get('lang')==='kk'?'kk':'ru');const [complexity,C]=useState<'simple'|'advanced'>('simple');
 return <><button data-int-fixture-lang onClick={()=>L(language==='ru'?'kk':'ru')}>lang</button><button data-int-fixture-mode onClick={()=>C(complexity==='simple'?'advanced':'simple')}>mode</button><IntelligenceWorkspace initial={initial} language={language} complexity={complexity} title="Математика и данные" saveStatus={status} saveBusy={false} save={(p,ack)=>{
   setInitial(decodeIntelligenceProject(JSON.parse(JSON.stringify(p))));
   S('writing');
   setTimeout(()=>{localStorage.setItem('int-fixture',JSON.stringify(p));ack();S(v=>v==='idle'||v==='writing'?'saved':v);},250);
   return true;
  }} setDirty={d=>S(d?'dirty':'idle')} newProject={()=>{}} openProjects={()=>{}} settings={()=>{}} openLegacy={()=>{}} onExport={p=>JSON.stringify(p)} onImport={()=>{}}/></>;
}
createRoot(document.getElementById('root')!).render(<App/>);

