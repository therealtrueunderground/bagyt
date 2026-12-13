import { createRoot } from 'react-dom/client';
import { Workspace } from '@bagyt/workspace';
import { nativeShelf } from '@bagyt/native-store';
import { Workbench, DocumentTabs } from './Workbench';
import { planCommandLabel } from './CommandLabel';

const root=createRoot(document.getElementById('root')!);
function start(){
 void nativeShelf().then(props=>root.render(<Workspace platform="desktop" desktopLabel={planCommandLabel} desktopLayout={Workbench} desktopDocuments={DocumentTabs} {...props}/>),
  ()=>root.render(<main role="alert"><p lang="kk">Жобалар ашылмады.</p><p lang="ru">Не удалось открыть проекты.</p><button onClick={start}>Қайталау / Повторить</button></main>));
}
start();
