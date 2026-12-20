import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createSpatialProgram,decodeSpatialProgram} from '../packages/workspace/src/spatial-logic';
import {SpatialLogicEditor} from '../packages/workspace/src/spatial-logic-editor';
const key='spatial-logic-fixture-project';
function App(){
 const [program,setProgram]=useState(()=>{const raw=localStorage.getItem(key);return raw?decodeSpatialProgram(JSON.parse(raw)):createSpatialProgram()});
 const language=new URLSearchParams(location.search).get('lang')==='kk'?'kk':'ru';
 return <SpatialLogicEditor language={language} program={program} onChange={next=>{setProgram(next);localStorage.setItem(key,JSON.stringify(next));}}/>;
}
createRoot(document.getElementById('root')!).render(<App/>);

