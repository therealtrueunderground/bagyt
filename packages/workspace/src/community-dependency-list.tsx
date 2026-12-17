import type {CommunityDependency} from './community-dependencies'

export function CommunityDependencyList({rows,locale,ready,recover,openImport}:{
 rows:readonly CommunityDependency[];locale:'ru'|'kk';ready:boolean;
 recover:(row:CommunityDependency)=>void;openImport?:()=>void
}){
 const t=(ru:string,kk:string)=>locale==='ru'?ru:kk
 const status={
  available:t('Подключена точная версия.','Дәл нұсқа қосулы.'),
  disabled:t('Эта версия отключена.','Бұл нұсқа өшірілген.'),
  'built-in':t('Точная встроенная версия доступна локально.','Кірістірілген дәл нұсқа жергілікті жерде бар.'),
  'component-missing':t('В точной версии нет запрошенного элемента. Другой элемент не подставлен.',
    'Дәл нұсқада сұралған элемент жоқ. Оның орнына басқа элемент қойылмады.'),
  'wrong-version':t('Нужен исходный JSON именно этой версии. Другая версия её не заменит.',
    'Дәл осы нұсқаның бастапқы JSON файлы қажет. Басқа нұсқа оны алмастырмайды.'),
  'file-needed':t('Эта версия не установлена. Нужен её исходный локальный JSON.',
    'Бұл нұсқа орнатылмаған. Оның бастапқы жергілікті JSON файлы қажет.'),
 }
 return <ul className="bgl-dependencies" aria-label={t('Версии зависимостей','Тәуелділіктердің нұсқалары')}>
  {rows.map(item=><li key={item.key} tabIndex={-1} data-lab-dependency={item.key} data-lab-dependency-state={item.mode}>
   <div><strong>{item.id} · v{item.version}</strong> · {t('Узлы','Түйіндер')} {item.nodes.map(node=>'#'+node.id).join(', ')}</div>
   <div>{status[item.mode]}</div>
   {item.otherVersions.length>0&&<small>{t('Другие версии в каталоге: ','Каталогтағы басқа нұсқалар: ')}{item.otherVersions.join(', ')}</small>}
   {item.manifest?<button type="button" disabled={!ready} data-lab-recover-dependency
    onClick={()=>recover(item)}>{item.mode==='disabled'?t('Включить эту версию','Осы нұсқаны қосу'):
     t('Восстановить эту версию','Осы нұсқаны қалпына келтіру')}</button>:
    (item.mode==='file-needed'||item.mode==='wrong-version')&&openImport&&<button type="button" disabled={!ready} data-lab-import-dependency
     onClick={openImport}>{t('К импорту в Community','Community импорттауына өту')}</button>}
  </li>)}
 </ul>
}
