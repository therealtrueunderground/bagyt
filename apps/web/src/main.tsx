import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Workspace, accountProjects, school, type GuestShelf } from '@bagyt/workspace';
import { LEGACY_SLOT, createGuestProject, listGuestProjects, openGuestProject, setGuestTrash } from '@bagyt/project-store';
import charynImage from '../../../ui/media/charyn.webp';
import './compact-entry.css';
import {OfflineStatus} from './offline-status';
import {webGuideAi} from './guide-ai';
import {InstallApp,catchInstallOffer} from './install';

const rememberedKey=()=>'bagyt-active-guest-project'+(school.owner()?':'+school.owner():'');
const AccountPanel = import.meta.env.VITE_BAGYT_SYNTHETIC_ACCOUNTS==='1' &&
 location.protocol==='https:' && location.hostname==='127.0.0.1'
 ? lazy(()=>import('./managed-account')) : undefined;
function startingProject(){
 try {
  const slot=localStorage.getItem(rememberedKey());
  if(slot)return {slot,store:openGuestProject(slot)};
 } catch { /* A preference is not project data. */ }
 return {slot:LEGACY_SLOT,store:openGuestProject(LEGACY_SLOT)};
}
const root=createRoot(document.getElementById('root')!);
const shelf:GuestShelf={
 initialSlot:LEGACY_SLOT,list:()=>listGuestProjects(true),create:createGuestProject,open:openGuestProject,
 localTrash:setGuestTrash,
 remember(slot){try{localStorage.setItem(rememberedKey(),slot);}catch{ /* The IndexedDB commit still stands. */ }}
};
function render(start:ReturnType<typeof startingProject>){
 root.render(<Workspace key={school.owner()??''} platform="web" store={start.store} shelf={{...shelf,initialSlot:start.slot}} sourceImage={charynImage} guideAi={webGuideAi}
  settingsExtra={lang=><><InstallApp lang={lang}/><OfflineStatus lang={lang}/>{AccountPanel&&<Suspense fallback={null}><AccountPanel lang={lang}/></Suspense>}</>}/>);
}
// Workspace handles a missing or trashed last selection without accidentally
// opening an unrelated legacy project or issuing two separate reads.
school.attachProjects(accountProjects);
render(startingProject());
// Each person has a shelf of their own, so another person means a fresh workspace.
let person=school.owner();
school.subscribe(()=>{if(person===school.owner())return;person=school.owner();render(startingProject());});
// Accounts appear only where the server offers them; a static copy stays account-free.
school.start();

catchInstallOffer();
// Registration is Web-only and does not replace an active editing session.
if(import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
 window.addEventListener('load',()=>{void navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').catch(()=>{});},{once:true});
}
