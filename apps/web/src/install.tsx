import {useSyncExternalStore} from 'react'

type Lang='ru'|'kk'
type Offer=Event&{prompt():Promise<{outcome:'accepted'|'dismissed'}>}
type State='browser'|'offered'|'asking'|'accepted'|'dismissed'

// The browser offers the installation once, usually before the settings are open, so the offer is kept here.
let offer:Offer|undefined, state:State='browser'
const listeners=new Set<()=>void>()
const set=(next:State)=>{state=next;for(const tell of listeners)tell()}
export function catchInstallOffer(){
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();offer=event as Offer;set('offered')})
 window.addEventListener('appinstalled',()=>{offer=undefined;set('accepted')})
}
const subscribe=(tell:()=>void)=>{listeners.add(tell);return ()=>{listeners.delete(tell)}}
async function install(){
 const now=offer
 if(!now)return
 offer=undefined;set('asking')
 try{set((await now.prompt()).outcome)}catch{set('browser')}
}
const standalone=()=>matchMedia('(display-mode: standalone)').matches||(navigator as {standalone?:boolean}).standalone===true
const apple=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1)

const copy={
 ru:{
  title:'Приложение BAĞYT',button:'Установить на это устройство',installed:'BAĞYT уже открыт как приложение.',
  offered:'Будет свой значок, весь экран и работа без интернета.',asking:'Подтверди установку в окне браузера.',
  accepted:'Готово. Значок BAĞYT появится среди приложений.',dismissed:'Не установили. Кнопка вернётся, когда откроешь BAĞYT в следующий раз.',
  apple:'На iPhone и iPad: открой эту страницу в Safari, нажми «Поделиться», затем «На экран „Домой“».',
  browser:'В меню браузера выбери «Установить приложение» или «Добавить на главный экран».',
 },
 kk:{
  title:'BAĞYT қолданбасы',button:'Осы құрылғыға орнату',installed:'BAĞYT қолданба ретінде ашылып тұр.',
  offered:'Өз белгішесі, толық экран және интернетсіз жұмыс болады.',asking:'Браузер терезесінде орнатуды раста.',
  accepted:'Дайын. BAĞYT белгішесі қолданбалар арасында пайда болады.',dismissed:'Орнатылмады. Түйме BAĞYT-ты келесі ашқанда қайта шығады.',
  apple:'iPhone мен iPad-та: осы бетті Safari-де аш, «Бөлісу» түймесін, содан кейін «Басты экранға» тармағын бас.',
  browser:'Браузер мәзірінен «Қолданбаны орнату» не «Басты экранға қосу» тармағын таңда.',
 },
}

export function InstallApp({lang}:{lang:Lang}){
 const now=useSyncExternalStore(subscribe,()=>state), t=copy[lang]
 const say=standalone()?t.installed:now==='browser'?(apple()?t.apple:t.browser):t[now]
 return <section className="web-settings web-offline" id="install" aria-labelledby="web-install-title" data-install={standalone()?'installed':now}>
  <h2 id="web-install-title">{t.title}</h2>
  <p role="status">{say}</p>
  {now==='offered'&&!standalone()&&<button className="v1-btn v1-primary" type="button" data-install-button onClick={()=>void install()}>{t.button}</button>}
 </section>
}
