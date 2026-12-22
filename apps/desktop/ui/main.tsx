import { createRoot } from 'react-dom/client';
import { Workspace } from '@bagyt/workspace';
import { nativeGuideAi, nativeShelf } from '@bagyt/native-store';
import { Workbench, DocumentTabs } from './Workbench';
import { planCommandLabel } from './CommandLabel';
import { OfflineAvailability } from './OfflineAvailability';
import { SavedFile } from './SavedFile';

const root=createRoot(document.getElementById('root')!);
const guideAi=nativeGuideAi();
function start(){
 void nativeShelf().then(props=>root.render(<><Workspace platform="desktop" desktopLabel={planCommandLabel} desktopLayout={Workbench} desktopDocuments={DocumentTabs} settingsExtra={lang=><OfflineAvailability lang={lang}/>} guideAi={guideAi} {...props}/><SavedFile/></>),
  ()=>root.render(<main role="alert"><p lang="kk">Жобалар ашылмады.</p><p lang="ru">Не удалось открыть проекты.</p><button onClick={start}>Қайталау / Повторить</button></main>));
}
start();
