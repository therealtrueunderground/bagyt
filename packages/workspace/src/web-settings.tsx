/// <reference types="vite/client" />
import type {ReactNode} from 'react';
import radixLicense from '../../../ui/radix-primitives.LICENSE?raw';
type Mode='guided'|'compare'|'studio';
const labels={
 ru:{title:'Настройки',language:'Язык BAĞYT',depth:'Как работать',intro:'Способ работы сохраняется на этом устройстве. Он не меняет возрастных ограничений и прав доступа. В Атласе можно отдельно выбрать глубину объяснений.',modes:['Читаем вместе','Пробую сам','Веду проект'],help:['Крупные действия и понятный первый шаг.','Можно сопоставлять способы и результаты.','Больше точных настроек и самостоятельного выбора.'],data:'Мои проекты и экспорт',licenses:'Лицензии компонентов'},
 kk:{title:'Баптаулар',language:'BAĞYT тілі',depth:'Жұмыс тәсілі',intro:'Жұмыс тәсілі осы құрылғыда сақталады. Ол жасқа қатысты шектеулер мен қол жеткізу құқықтарын өзгертпейді. Атласта түсіндіру деңгейін бөлек таңдауға болады.',modes:['Бірге оқимыз','Өзім байқап көремін','Жоба жүргіземін'],help:['Ірі басқару тетіктері және түсінікті алғашқы қадам.','Тәсілдер мен нәтижелерді салыстыруға болады.','Дәл баптаулар мен дербес таңдау мүмкіндігі көбірек.'],data:'Менің жобаларым және экспорт',licenses:'Компонент лицензиялары'},
} as const;
export function WebSettings({lang,mode,setLanguage,setMode,shelf,orientation}:{lang:'ru'|'kk';mode:Mode;setLanguage:(v:'ru'|'kk')=>void;setMode:(v:Mode)=>void;shelf:boolean;orientation:ReactNode}) {
 const t=labels[lang];
 return <section className="web-settings" data-i18n-status={lang==='kk'?'kk_review_pending':undefined} aria-labelledby="settings-title">
  <h1 id="settings-title">{t.title}</h1>
  <label>{t.language}<select value={lang} onChange={e=>setLanguage(e.currentTarget.value==='kk'?'kk':'ru')}>
   <option value="ru" lang="ru">Русский</option><option value="kk" lang="kk">Қазақша</option>
  </select></label>
  <fieldset><legend>{t.depth}</legend><p>{t.intro}</p>{(['guided','compare','studio'] as const).map((option,i)=><label key={option}>
   <input type="radio" name="web-depth" value={option} checked={option===mode} onChange={()=>setMode(option)}/>
   <span><strong>{t.modes[i]}</strong><small>{t.help[i]}</small></span>
  </label>)}</fieldset>
  {orientation}
  {shelf&&<a href="#projects">{t.data} <span aria-hidden="true">→</span></a>}
  <details className="component-credits"><summary>{t.licenses}</summary><p>Radix UI Tabs · MIT</p><pre lang="en">{radixLicense}</pre></details>
 </section>;
}
