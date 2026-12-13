import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Group, Panel, Separator, useGroupRef, usePanelRef, type Layout } from 'react-resizable-panels';
import type { PlanLayoutProps, DesktopDocumentsProps } from '@bagyt/workspace';
import { CommandLabel } from './CommandLabel';
import './workbench.css';

const labels = {
  ru: {
    layout: 'Панели рабочего пространства', objects: 'Объекты', properties: 'Свойства',
    focus: 'Только план', restore: 'Вернуть панели', reset: 'Сбросить раскладку',
    left: 'Ширина списка объектов', right: 'Ширина свойств', hint: 'Меняй ширину стрелками',
    keys:'Горячие клавиши',history:'Отменить / повторить',done:'Закрыть',position:'Слева и сверху',
    pan:'Сдвинуть увеличенный план',nudge:'На плане: сдвинуть предмет на',
    documents:'Открытые проекты', projects:'Все проекты', new:'Создать', close:'Закрыть вкладку',
    switch:'Переключить проект: Ctrl + Page Up / Page Down', failed:'Не удалось открыть работу. Текущий проект не изменён.',
    copy:'Дублировать', center:'В центр', aisle:'120 см справа',
    reserve:'Поставить правый край предмета в 120 см от стены. Другие предметы не переместятся.',
    save:'Заверши правку, чтобы переключить проект.',
  },
  kk: {
    layout: 'Жұмыс аймағының панельдері', objects: 'Нысандар', properties: 'Қасиеттер',
    focus: 'Тек жоспар', restore: 'Панельдерді қайтару', reset: 'Бастапқы көрініс',
    left: 'Нысандар тізімінің ені', right: 'Қасиеттер панелінің ені', hint: 'Енін көрсеткі пернелермен өзгерт',
    keys:'Пернелер тіркесімі',history:'Болдырмау / қайталау',done:'Жабу',position:'Сол жақтан және жоғарыдан',
    pan:'Үлкейтілген жоспарды жылжыту',nudge:'Жоспарда затты жылжыту:',
    documents:'Ашық жобалар', projects:'Барлық жоба', new:'Жаңа жоба', close:'Қойындыны жабу',
    switch:'Басқа жобаға өту: Ctrl + Page Up / Page Down', failed:'Жоба ашылмады. Қазіргі жоба өзгерген жоқ.',
    copy:'Көшірмесін жасау', center:'Ортаға', aisle:'Оң жақта 120 см',
    reserve:'Заттың оң жақ шетін қабырғадан 120 см қашықтыққа қой. Басқа заттар қозғалмайды.',
    save:'Басқа жобаға өту үшін өңдеуді аяқта.',
  },
};

const field = (node:EventTarget|null) => node instanceof HTMLElement &&
  (node.isContentEditable || node.closest('input,textarea,select,[role=separator],dialog'));

// This is document navigation, not a cache of mounted editors. Only IDs and
// labels live in memory; selectProject validates and reopens SQLite on each swap.
export function DocumentTabs({lang,active,blocked,failed,open,projects,workshop,trashed}:DesktopDocumentsProps) {
  const t=labels[lang];
  const [tabs,setTabs]=useState<NonNullable<DesktopDocumentsProps['active']>[]>([]);
  const selected=useRef<HTMLButtonElement>(null);
  const slot=active?.slot, title=active?.title;
  useEffect(()=>{
    if(slot && title)setTabs(old=>old.some(doc=>doc.slot===slot)
      ? old.map(doc=>doc.slot===slot?{slot,title}:doc)
      : [...old,{slot,title}]);
  },[slot,title]);
  // The tab strip stays mounted while the shelf is open. Forget removed
  // documents there, before the next editor or Ctrl+Page navigation.
  useEffect(()=>{
    if(!trashed.length)return;
    setTabs(old=>{
      const kept=old.filter(doc=>!trashed.some(row=>row.slot===doc.slot));
      return kept.length===old.length?old:kept;
    });
  },[trashed]);
  useEffect(()=>{
    if(!slot)return;
    selected.current?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[slot,tabs]);
  useEffect(()=>{
    if(!slot)return;
    const cycle=(event:globalThis.KeyboardEvent)=>{
      if(event.defaultPrevented||event.isComposing||event.repeat||event.altKey||event.shiftKey||
        !(event.ctrlKey||event.metaKey)||field(event.target)||document.querySelector('dialog[open]'))return;
      const delta=event.key==='PageUp'?-1:event.key==='PageDown'?1:0;
      const index=tabs.findIndex(doc=>doc.slot===slot);
      if(!delta||index===-1||tabs.length<2)return;
      event.preventDefault();
      if(!blocked)open(tabs[(index+tabs.length+delta)%tabs.length]!.slot);
    };
    window.addEventListener('keydown',cycle);
    return ()=>window.removeEventListener('keydown',cycle);
  },[slot,tabs,blocked,open]);
  if(!active)return null;
  return <>
    <nav className="desk-docs" aria-label={t.documents}>
      <button type="button" data-doc-projects onClick={projects} disabled={blocked}>{t.projects}</button>
      <div className="desk-tabs" title={t.switch}>
        {tabs.map((doc,i)=>{
          const current=doc.slot===slot;
          const name=doc.title+(tabs.some(other=>other!==doc&&other.title===doc.title)?' · '+(i+1):'');
          return <div key={doc.slot} className="desk-tab" data-current={current}>
            <button type="button" data-doc-open ref={current?selected:undefined} dir="auto" title={name}
              aria-current={current?'page':undefined} disabled={!current&&blocked}
              onClick={()=>{if(!current)open(doc.slot);}}>{name}</button>
            <button type="button" className="desk-close" disabled={current&&blocked}
              aria-label={t.close+': '+name} title={t.close} onClick={()=>{
                setTabs(previous=>previous.filter(other=>other.slot!==doc.slot));
                if(current)projects();else selected.current?.focus();
              }}>×</button>
          </div>;
        })}
      </div>
      <button type="button" data-doc-new disabled={blocked} onClick={workshop}>+ {t.new}</button>
    </nav>
    {failed&&<p role="alert" className="desk-error">{t.failed}</p>}
    {blocked&&tabs.length>1&&<p className="desk-pending">{t.save}</p>}
  </>;
}

const motions:Record<string,readonly [number,number]> = {
  ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]
};

function PlanToolbar({lang, guided, focused, hasObjects, hasProperties, toggleLeft, toggleRight,
  focusCanvas, reset, selection}:Pick<PlanLayoutProps,'lang'|'selection'> & {
  guided:boolean;focused:boolean;hasObjects:boolean;hasProperties:boolean;
  toggleLeft:()=>void;toggleRight:()=>void;focusCanvas:()=>void;reset:()=>void;
}) {
  const t=labels[lang];
  const help=useRef<HTMLDialogElement>(null);
  // APG toolbar: a single tab stop; removing a contextual command cannot
  // strand the next Tab on a disabled or missing control.
  const [active,setActive]=useState('objects');
  const unavailable = (guided && active==='reset') || (active==='copy'&&!selection?.copy) ||
    (active==='center'&&!selection) || (active==='aisle'&&!selection?.alignAisle);
  const current=unavailable?'objects':active;
  const tab=(id:string)=>({tabIndex:id===current?0:-1,onFocus:()=>setActive(id)});
  function navigate(event:KeyboardEvent<HTMLDivElement>) {
    if(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing)return;
    const list=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const i=list.indexOf(event.target as HTMLButtonElement);
    if(i===-1)return;
    switch(event.key){
      case 'Home':list[0]?.focus();break;
      case 'End':list.at(-1)?.focus();break;
      case 'ArrowLeft':list[(i+list.length-1)%list.length]?.focus();break;
      case 'ArrowRight':list[(i+1)%list.length]?.focus();break;
      default:return;
    }
    event.preventDefault();
  }
  return <>
    <div className="dock-actions" role="toolbar" aria-label={t.layout} onKeyDown={navigate}>
      <button type="button" {...tab('objects')} aria-controls="objects" aria-pressed={hasObjects} onClick={toggleLeft}>
        <CommandLabel name="layout-sidebar" label={t.objects} caption={guided?t.objects:undefined}/>
      </button>
      <button type="button" {...tab('properties')} aria-controls="properties" aria-pressed={hasProperties} onClick={toggleRight}>
        <CommandLabel name="layout-sidebar-right" label={t.properties} caption={guided?t.properties:undefined}/>
      </button>
      <button type="button" {...tab('focus')} data-canvas-focus="" aria-pressed={focused} onClick={focusCanvas} aria-keyshortcuts="F6">
        <CommandLabel name={focused?'minimize':'maximize'} label={focused?t.restore:t.focus} hint={(focused?t.restore:t.focus)+' · F6'}/>
      </button>
      {!guided&&<button type="button" {...tab('reset')} data-reset-layout="" onClick={reset}>
        <CommandLabel name="layout-grid" label={t.reset}/>
      </button>}
      <button type="button" {...tab('keys')} data-desk-keys="" aria-haspopup="dialog" onClick={()=>help.current?.showModal()}>
        <CommandLabel name="keyboard" label={t.keys}/>
      </button>
      {selection&&<div className="dock-selection" role="group" aria-label={selection.label}>
        <strong dir="auto" title={selection.label}>{selection.label}</strong>
        <output aria-label={t.position}>X {selection.x} · Y {selection.y} см</output>
        <button type="button" {...tab('copy')} data-selection-copy onClick={selection.copy} disabled={!selection.copy} aria-keyshortcuts="Control+D Meta+D">
          <CommandLabel name="copy" label={t.copy} hint={t.copy+' · Ctrl + D'}/>
        </button>
        <button type="button" {...tab('center')} data-selection-center onClick={selection.center}>
          <CommandLabel name="focus-2" label={t.center}/>
        </button>
        <button type="button" {...tab('aisle')} data-selection-aisle onClick={selection.alignAisle} disabled={!selection.alignAisle}>
          <CommandLabel name="layout-align-right" label={t.aisle} hint={t.reserve} caption="120 см"/>
        </button>
      </div>}
    </div>
    <dialog className="desk-keys" ref={help} aria-labelledby="desk-keys-title">
      <h2 id="desk-keys-title">{t.keys}</h2>
      <dl>{[
        ['F6',t.focus+' / '+t.restore],['Ctrl + Z / Ctrl + Shift + Z',t.history],
        ['Ctrl + D',t.copy],['← ↑ ↓ →',t.pan],
        ['Shift + ← ↑ ↓ →',t.nudge+' 1 см'],['Ctrl + ← ↑ ↓ →',t.nudge+' 10 см'],
        ['Ctrl + Page Up / Down',t.documents],
      ].map(([shortcut,action])=><div key={shortcut}><dt>{action}</dt><dd><kbd>{shortcut}</kbd></dd></div>)}</dl>
      <button type="button" className="btn solid" onClick={()=>help.current?.close()}>{t.done}</button>
    </dialog>
  </>;
}

// Layout is ephemeral window state, never a project command. The same canvas
// stays mounted while both adjacent panels collapse, expand or resize.
export function Workbench({lang, mode, children: [board, inspector], outline, undo, redo, selection}: PlanLayoutProps) {
  const t = labels[lang];
  const group = useGroupRef();
  const left = usePanelRef();
  const right = usePanelRef();
  const guided = mode === 'guided';
  // Make the first action (add an object) reachable even on an empty
  // guided plan. Expanding the inspector is explicit, never mid-drag.
  const [hasObjects, showObjects] = useState(true);
  const [hasProperties, showProperties] = useState(!guided);
  const focused = !hasObjects && !hasProperties;
  const previous = useRef<Layout | null>(null);
  const standard = guided
    ? {objects: 25, scene: 75, properties: 0}
    : {objects: 19, scene: 57, properties: 24};

  function focusCanvas() {
    if (!group.current) return;
    if (focused) group.current.setLayout(previous.current ?? standard);
    else {
      previous.current = group.current.getLayout();
      group.current.setLayout({objects: 0, scene: 100, properties: 0});
    }
  }

  function keys(event: KeyboardEvent) {
    const target = event.target;
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || field(target)) return;
    const canvas = event.currentTarget.querySelector<HTMLCanvasElement>('canvas[data-plan]');
    // Escape ends the gesture first. Never commit an edit through a drag.
    if (canvas?.dataset.dragging==='true' || canvas?.dataset.panning==='true') return;
    const delta = motions[event.key];
    if (delta && target===canvas && selection && !event.metaKey && event.ctrlKey !== event.shiftKey) {
      const step = event.shiftKey ? 1 : 10;
      if (!event.repeat) selection.nudge(delta[0]*step,delta[1]*step);
    }
    else if (event.key === 'Escape' && focused) focusCanvas();
    else if (event.key === 'F6' && !event.repeat) focusCanvas();
    else if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.code==='KeyD'){
      if(!event.repeat)selection?.copy?.();
    }
    else if ((event.ctrlKey || event.metaKey) && event.code === 'KeyZ') event.shiftKey ? redo() : undo();
    else if (event.ctrlKey && !event.shiftKey && event.code === 'KeyY') redo();
    else return;
    event.preventDefault();
  }

  return <div className="plan-dock" data-selection={!!selection} onKeyDown={keys}>
    <PlanToolbar lang={lang} guided={guided} selection={selection} focused={focused}
      hasObjects={hasObjects} hasProperties={hasProperties} focusCanvas={focusCanvas}
      toggleLeft={()=>hasObjects?left.current?.collapse():left.current?.expand()}
      toggleRight={()=>hasProperties?right.current?.collapse():right.current?.expand()}
      reset={()=>group.current?.setLayout(standard)}/>
    <div className="dock-space">
      <Group id="plan-panes" disableCursor groupRef={group} defaultLayout={standard}
        onLayoutChange={layout => {
          showObjects(layout.objects !== 0);
          showProperties(layout.properties !== 0);
        }}>
        <Panel id="objects" panelRef={left} collapsible minSize="174px" maxSize="35%"
          groupResizeBehavior="preserve-pixel-size" inert={!hasObjects}>
          <aside aria-label={t.objects}>{outline}</aside>
        </Panel>
        <Separator className="dock-grip" aria-label={t.left} title={t.hint}/>
        <Panel id="scene" minSize="290px">{board}</Panel>
        <Separator className="dock-grip" aria-label={t.right} title={t.hint}/>
        <Panel id="properties" panelRef={right} collapsible minSize="210px" maxSize="40%"
          groupResizeBehavior="preserve-pixel-size" inert={!hasProperties}>
          {inspector}
        </Panel>
      </Group>
    </div>
  </div>;
}
