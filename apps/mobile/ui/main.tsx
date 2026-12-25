import { createRoot } from 'react-dom/client';
import { Workspace } from '@bagyt/workspace';
import { nativeShelf } from '@bagyt/native-store';
import charynImage from '../../../ui/media/charyn.webp';
import { listenForBack } from './back';
import { MobileHome } from './mobile-home';
import './mobile.css';

listenForBack();
const root=createRoot(document.getElementById('root')!);
function start(){
 root.render(<main className="mobile-launch" aria-busy="true"><strong>BAĞYT</strong><div role="status">
  <p lang="kk">Жобалар ашылып жатыр…</p><p lang="ru">Открываю проекты…</p>
 </div></main>);
 void nativeShelf().then(props=>root.render(<Workspace platform="mobile" mobileHome={MobileHome} sourceImage={charynImage} {...props}/>),
  ()=>root.render(<main className="mobile-launch"><strong>BAĞYT</strong><div role="alert">
   <p lang="kk">Жобалар ашылмады.</p><p lang="ru">Не удалось открыть проекты.</p>
  </div><button type="button" onClick={start}>Қайталау / Повторить</button></main>));
}
start();
