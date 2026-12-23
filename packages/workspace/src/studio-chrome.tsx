import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKey } from 'react'
import './studio-chrome.css'

import {commands,shortcuts,type Command,type StudioActions} from './studio-command-contract'
export type {StudioActions} from './studio-command-contract'

const workspaces = {
  space: ['Космос', 'Ғарыш'],
  engineering: ['Инженерия', 'Инженерия'],
  intelligence: ['Искусственный интеллект', 'Жасанды интеллект'],
} as const
export type StudioWorkspace = keyof typeof workspaces
const tabs = Object.keys(workspaces) as StudioWorkspace[]
type Sheet = 'docs' | 'shortcuts' | 'about' | 'recent'
type Entry = Command | 'workspaces' | null
export type OpenProject = {
  slot: string; title: string; active: boolean; unsaved: boolean; disabled: boolean
  open: () => void; close: () => void
}
export type StudioChromeProps = {
  language: 'ru' | 'kk'
  workspace: StudioWorkspace | 'studio'
  title: string
  status?: string
  onWorkspace: (workspace: StudioWorkspace) => void
  actions: StudioActions
  recentProjects?: readonly { slot: string; title: string; open: () => void }[]
  // Tabs of the window. The slot never reaches the page.
  openProjects?: readonly OpenProject[]
  checked?: Partial<Record<Command, boolean>>
  unavailable?: Partial<Record<Command, string>>
  // Keys the open laboratory handles itself, for the shortcut list.
  sceneKeys?: readonly (readonly [label: string, keys: string])[]
}

const menuNames = {
  file: ['Файл', 'Файл'], edit: ['Правка', 'Өңдеу'], view: ['Вид', 'Көрініс'], add: ['Добавить', 'Қосу'],
  project: ['Проект', 'Жоба'], simulation: ['Симуляция', 'Симуляция'],
  window: ['Окно', 'Терезе'], help: ['Справка', 'Анықтама'],
} as const
type Menu = keyof typeof menuNames
const allMenus = Object.keys(menuNames) as Menu[]
const contents: Record<Menu, Entry[]> = {
  file: ['new', 'open', 'recent', null, 'save', 'saveAs', null, 'import', 'export', 'exportImage', 'exportModel', null, 'close'],
  edit: ['undo', 'redo', null, 'cut', 'copy', 'paste', 'duplicate', 'delete', 'selectAll', null, 'preferences'],
  view: ['focus', 'zoomIn', 'zoomOut', null, 'camera', 'isometric', null, 'overlays', 'vectors', 'grid', null, 'panels', 'maximize'],
  add: ['add', null, 'addBox', 'addConveyor', 'addSensor', 'addSwitch', 'addModel', null, 'group', 'component'],
  project: ['projectSettings', 'info', 'properties'],
  simulation: ['run', 'pause', 'step', 'stop', 'reset', null, 'simulationSettings'],
  window: ['workspaces', null, 'panels', 'restore', null, 'theme'],
  help: ['docs', 'tutorials', 'knowledge', 'shortcuts', null, 'about'],
}
type Popup = { name: Menu; anchor: HTMLButtonElement; last?: boolean; hovered?: boolean; context?: StudioWorkspace }

const shortcutKeys = Object.keys(shortcuts) as Command[]
// A docked Guide is a non-modal dialog. Only block scene keys while focus
// is inside it, or when a true modal makes the rest of the window inert.
const modalSelector = typeof CSS !== 'undefined' && CSS.supports('selector(dialog:modal)')
  ? 'dialog:modal' : 'dialog[open]'

export function studioShortcut(event: KeyboardEvent): Command | undefined {
  if (event.altKey || event.defaultPrevented || event.isComposing) return
  // Physical letter positions keep Ctrl+S etc. available on Cyrillic layouts.
  if (event.ctrlKey || event.metaKey) {
    const key = event.code.replace(/^Key|^Digit/, '').replace('Comma', ',')
    if (key === 'Y' && !event.shiftKey) return 'redo'
    const combo = (event.shiftKey ? 'Ctrl+Shift+' : 'Ctrl+') + key
    return shortcutKeys.find(id => shortcuts[id] === combo)
  }
  if (event.shiftKey && event.code === 'KeyA') return 'add'
  if (event.key === '+' || event.code === 'NumpadAdd') return 'zoomIn'
  if (event.key === '-' || event.code === 'NumpadSubtract') return 'zoomOut'
  if (!event.shiftKey && (event.key === 'Delete' || event.key === 'F1'))
    return event.key === 'Delete' ? 'delete' : 'docs'
}

function nextIndex(index: number, total: number, key: string) {
  if (key === 'Home') return 0
  if (key === 'End') return total - 1
  return (index + (key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1) + total) % total
}
function notifyGuide() {
  queueMicrotask(() => window.dispatchEvent(new Event('bagyt:guide-target')))
}

export function StudioChrome({
  language, workspace, title, status, onWorkspace, actions, checked, unavailable, recentProjects = [], openProjects = [], sceneKeys = [],
}: StudioChromeProps) {
  const ru = language === 'ru'
  const lang = ru ? 0 : 1
  const spaces = ru ? 'Рабочие пространства' : 'Жұмыс кеңістіктері'
  const menuId = useId()
  const titleId = useId()
  const bar = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [tabFocus, setTabFocus] = useState<StudioWorkspace | null>(null)
  const [active, setActive] = useState<Menu>('file')
  const [popup, setPopup] = useState<Popup | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  // Only a laboratory with a scene of its own has something to add.
  const menus = allMenus.filter(name => name !== 'add' || 'add' in actions)
  const effective: StudioActions = {
    ...actions,
    recent: actions.recent ?? (recentProjects.length ? () => setSheet('recent') : undefined),
    docs: actions.docs ?? (() => setSheet('docs')),
    shortcuts: actions.shortcuts ?? (() => setSheet('shortcuts')),
    about: actions.about ?? (() => setSheet('about')),
  }
  function dismiss() {
    popup?.anchor.focus({ preventScroll: true })
    setPopup(null)
  }
  function run(command: Command) {
    const action = effective[command]
    if (!action) return
    dismiss()
    action()
  }
  function select(id: StudioWorkspace) {
    dismiss()
    if (workspace !== id) onWorkspace(id)
  }
  function openMenu(name: Menu, anchor: HTMLButtonElement, last = false, hovered = false) {
    setActive(name)
    setPopup({ name, anchor, last, hovered })
  }
  function moveMenu(name: Menu, key: string) {
    const next = menus[nextIndex(menus.indexOf(name), menus.length, key)]
    const anchor = next && bar.current?.querySelector<HTMLButtonElement>('[data-studio-menu="' + next + '"]')
    if (!anchor || !next) return
    anchor.focus()
    if (popup) openMenu(next, anchor)
  }
  useLayoutEffect(() => {
    if (sheet && !dialog.current?.open) dialog.current?.showModal()
  }, [sheet])

  useLayoutEffect(() => {
    const node = panel.current
    if (!popup || !node) return
    const { anchor, context, last } = popup
    // The top layer avoids clipping by a scrolled editor or a resized inspector.
    if (typeof node.showPopover === 'function' && !node.matches(':popover-open')) node.showPopover()
    const place = () => {
      const rect = anchor.getBoundingClientRect()
      node.style.left = Math.max(4, Math.min(rect.left, window.innerWidth - node.offsetWidth - 4)) + 'px'
      node.style.top = Math.max(4, Math.min(rect.bottom, window.innerHeight - node.offsetHeight - 4)) + 'px'
    }
    place()
    const items = node.querySelectorAll('button')
    const first = context ? tabs.indexOf(context) : last ? items.length - 1 : 0
    items[first]?.focus()
    function outside(event: Event) {
      const target = event.target
      if (target instanceof Node && !node?.contains(target) && !bar.current?.contains(target)) setPopup(null)
    }
    const close = () => setPopup(null)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    window.addEventListener('blur', close)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [popup])

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || sheet) return
    const command = studioShortcut(event)
    if (!command && !['F10', 'PageUp', 'PageDown'].includes(event.key)) return
    const target = event.target
    if (target instanceof Element && (target.closest('input, textarea, select, [contenteditable], [role=textbox], [role=combobox], [role=slider], [role=spinbutton], dialog, [role=dialog], .bg-guide, #studio-guide-target') ||
        (target.closest('[role=menu]') && !panel.current?.contains(target)))) return
    if (document.querySelector(modalSelector + ', [aria-modal=true]:not([hidden],dialog:not([open]))')) return
    if (event.key === 'F10' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault()
      if (popup) dismiss()
      else bar.current?.querySelector('button')?.focus()
      return
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
        (event.key === 'PageUp' || event.key === 'PageDown')) {
      event.preventDefault()
      const i = workspace === 'studio' ? (event.key === 'PageUp' ? 0 : -1) : tabs.indexOf(workspace)
      const next = tabs[nextIndex(i, tabs.length, event.key === 'PageUp' ? 'ArrowLeft' : 'ArrowRight')]
      if (next && !event.repeat) select(next)
      return
    }
    if (!command || !effective[command]) return
    if (command === 'delete' && (popup || target instanceof Element && target.closest('[data-studio-chrome]'))) return
    if ((command === 'copy' || command === 'cut') && !window.getSelection()?.isCollapsed) return
    event.preventDefault()
    if (!event.repeat || command === 'zoomIn' || command === 'zoomOut') run(command)
  })
  useEffect(() => {
    function keydown(event: KeyboardEvent) { handleShortcut(event) }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [])

  function onPopupKey(event: ReactKey<HTMLDivElement>) {
    if (!popup) return
    const { key } = event
    if (key === 'Tab') { dismiss(); return }
    if (key === 'Escape') dismiss()
    else if ((key === 'ArrowLeft' || key === 'ArrowRight') && !popup.context) moveMenu(popup.name, key)
    else {
      const items = Array.from(event.currentTarget.querySelectorAll('button'))
      const index = items.findIndex(item => item === document.activeElement)
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
        items[nextIndex(index, items.length, key)]?.focus()
      } else if (key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const cycle = [...items.slice(index + 1), ...items.slice(0, index + 1)]
        cycle.find(item => item.getAttribute('aria-label')?.toLowerCase().startsWith(key.toLowerCase()))?.focus()
      } else return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  function entry(id: Entry, index: number) {
    if (id === null) return <div key={index} role="separator" />
    if (id === 'workspaces') return <div key={id} role="group" aria-label={spaces}>
      <span className="bsc-group" aria-hidden="true">{spaces}</span>
      {tabs.map(tab => <button key={tab} type="button" tabIndex={-1} role="menuitemradio"
        aria-checked={workspace === tab} aria-label={workspaces[tab][lang]} data-studio-choose={tab}
        onClick={() => select(tab)}>
        <span aria-hidden="true">{workspace === tab ? '●' : ''}</span>
        <span>{workspaces[tab][lang]}</span>
      </button>)}
    </div>
    const label = id === 'maximize' && checked?.maximize
      ? (ru ? 'Свернуть сцену' : 'Көріністі кішірейту') : commands[id][lang]
    const enabled = !!effective[id]
    const state = checked?.[id]
    const reason = unavailable?.[id] ?? (id === 'recent'
      ? (ru ? 'В этом сеансе ещё нет доступных проектов' : 'Бұл сеанста әзірге қолжетімді жоба жоқ')
      : workspace === 'studio'
      ? (ru ? 'Сначала открой рабочее пространство' : 'Алдымен жұмыс кеңістігін аш')
      : (ru ? 'Команда недоступна в текущем состоянии' : 'Бұл күйде пәрмен қолжетімсіз'))
    const hint = enabled ? label + (shortcuts[id] ? ' · ' + shortcuts[id] : '') : reason
    const combo = shortcuts[id]
    const keys = combo?.startsWith('Ctrl+')
      ? combo.replace('Ctrl+', 'Control+') + ' ' + combo.replace('Ctrl+', 'Meta+')
      : combo === '+' ? 'Plus' : combo === '−' ? '-' : combo
    return <button key={id} type="button" role={state === undefined ? 'menuitem' : 'menuitemcheckbox'}
      tabIndex={-1} aria-checked={state} aria-disabled={!enabled} aria-label={label} title={hint}
      aria-description={enabled ? undefined : reason} aria-keyshortcuts={enabled ? keys : undefined}
      data-studio-command={id} onClick={() => run(id)}>
      <span aria-hidden="true">{state ? '✓' : ''}</span>
      <span>{label}</span>
      {shortcuts[id] && <kbd>{shortcuts[id]}</kbd>}
    </button>
  }

  return <header className="bsc" data-studio-chrome="" lang={language}>
    <div className="bsc-system">
      <span className="bsc-brand">BAĞYT Studio</span>
      <div ref={bar} role="menubar" aria-label={ru ? 'Главное меню' : 'Бас мәзір'} className="bsc-menus">
        {menus.map(name => {
          const expanded = popup?.name === name && !popup.context
          return <button key={name} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={expanded}
            aria-controls={expanded ? menuId : undefined} tabIndex={active === name ? 0 : -1}
            data-studio-menu={name} onFocus={() => setActive(name)}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse' && popup && !popup.context && !expanded)
                openMenu(name, event.currentTarget, false, true)
            }}
            onClick={event => expanded && !popup?.hovered ? dismiss() : openMenu(name, event.currentTarget)}
            onKeyDown={event => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
                openMenu(name, event.currentTarget, event.key === 'ArrowUp')
              else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) moveMenu(name, event.key)
              else if (event.key === 'Escape' && popup) dismiss()
              else return
              event.preventDefault()
              event.stopPropagation()
            }}>{menuNames[name][lang]}</button>
        })}
      </div>
      {title !== 'BAĞYT Studio' && <span className="bsc-title" title={title}>{title}</span>}
    </div>
    <div className="bsc-workspaces">
      <div ref={strip} className="bsc-tabs" role="tablist" aria-label={spaces}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setTabFocus(null) }}>
        {tabs.map(id => {
          const selected = id === workspace
          const context = popup?.context === id
          return <button key={id} type="button" data-studio-workspace={id} role="tab"
            title={workspaces[id][lang] + ' · Ctrl+PageUp / Ctrl+PageDown'}
            onFocus={() => setTabFocus(id)}
            tabIndex={id === (tabFocus ?? (workspace === 'studio' ? tabs[0] : workspace)) ? 0 : -1}
            aria-selected={selected} aria-haspopup="menu" aria-controls={context ? menuId : undefined}
            onClick={() => select(id)}
            onContextMenu={event => {
              event.preventDefault()
              setPopup({ name: 'window', anchor: event.currentTarget, context: id })
            }}
            onKeyDown={event => {
              const key = event.key
              if (key === 'ContextMenu' || (key === 'F10' && event.shiftKey))
                setPopup({ name: 'window', anchor: event.currentTarget, context: id })
              else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) {
                const next = nextIndex(tabs.indexOf(id), tabs.length, key)
                strip.current?.querySelectorAll('button')[next]?.focus()
              } else return
              event.preventDefault()
              event.stopPropagation()
            }}>{workspaces[id][lang]}</button>
        })}
      </div>
      {openProjects.length > 0 && <nav className="bsc-projects" aria-label={ru ? 'Открытые проекты' : 'Ашық жобалар'}>
        <ul>{openProjects.map(project => <li key={project.slot} data-active={project.active || undefined}>
          <button type="button" data-studio-project={project.active ? 'active' : ''} aria-current={project.active ? 'page' : undefined}
            disabled={project.disabled} aria-keyshortcuts="Delete"
            title={project.title + (project.active
              ? (ru ? ' · двойной щелчок меняет название' : ' · қос шерту атауын өзгертеді')
              : (ru ? ' · открыть' : ' · ашу'))}
            onClick={() => { if (!project.active) project.open() }}
            onDoubleClick={() => { if (project.active) actions.projectSettings?.() }}
            onAuxClick={event => { if (event.button === 1) { event.preventDefault(); project.close() } }}
            onKeyDown={event => {
              if (event.key !== 'Delete') return
              event.preventDefault()
              event.stopPropagation()
              project.close()
            }}>
            <bdi>{project.title}</bdi>
            {project.unsaved && <span data-studio-unsaved title={ru ? 'Есть несохранённые правки' : 'Сақталмаған өзгерістер бар'}>
              <span aria-hidden="true">•</span><span className="visually-hidden">{ru ? 'есть несохранённые правки' : 'сақталмаған өзгерістер бар'}</span></span>}
          </button>
          <button type="button" className="bsc-project-close" data-studio-project-close disabled={project.disabled} onClick={project.close}
            title={ru ? 'Закрыть вкладку. Проект останется в списке.' : 'Қойындыны жабу. Жоба тізімде қалады.'}
            aria-label={(ru ? 'Закрыть вкладку: ' : 'Қойындыны жабу: ') + project.title}>×</button>
        </li>)}</ul>
        {actions.new && <button type="button" className="bsc-project-new" data-studio-project-new onClick={actions.new}
          title={commands.new[lang]} aria-label={commands.new[lang]}>+</button>}
      </nav>}
      {status && <span role="status" className="bsc-status" title={status}>{status}</span>}
      <div id="studio-guide-target" ref={notifyGuide} />
    </div>

    {popup && <div ref={panel} key={popup.name} id={menuId} className="bsc-popup" role="menu"
      aria-label={popup.context ? spaces : menuNames[popup.name][lang]}
      popover={typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype ? 'manual' : undefined}
      onKeyDown={onPopupKey}
      onPointerMove={event => {
        const item = event.target instanceof Element && event.target.closest('button')
        if (event.pointerType === 'mouse' && item && item !== document.activeElement) item.focus({ preventScroll: true })
      }}>
      {contents[popup.name].map(entry)}
      {popup.name === 'help' && actions.guide && entry('guide', 5)}
    </div>}

    {sheet && <dialog className="bsc-help" data-studio-help={sheet === 'recent' ? undefined : sheet}
      data-studio-recents={sheet === 'recent' ? '' : undefined} ref={dialog} aria-labelledby={titleId}
      onClose={() => setSheet(null)}>
      <h2 id={titleId}>{commands[sheet][lang]}</h2>
      {sheet === 'recent' && <>
        <p>{ru ? 'Открытые в этом сеансе' : 'Осы сеанста ашылған жобалар'}</p>
        <ul>{recentProjects.map(project => <li key={project.slot}>
          <button type="button" onClick={() => {
            dialog.current?.close()
            project.open()
          }}><bdi>{project.title}</bdi></button>
        </li>)}</ul>
        {!recentProjects.length && <p role="status">{ru ? 'Нет доступных проектов' : 'Қолжетімді жоба жоқ'}</p>}
      </>}
      {sheet === 'docs' && <>
        <p>{ru ? 'Выбери вкладку над сценой. В меню «Файл» доступны проекты, а в меню «Правка» можно отменить изменение и открыть настройки.' :
          'Көріністің үстінен қойындыны таңда. «Файл» мәзірінде жобалар бар. «Өңдеу» мәзірінен өзгерісті болдырмауға және баптауларды ашуға болады.'}</p>
        <p>{ru ? '«Вид» управляет отображением сцены. Чтобы вернуть панели на прежние места, открой «Окно» и выбери «Восстановить расположение панелей».' :
          '«Көрініс» мәзірі нысандардың қалай көрсетілетінін басқарады. Панельдерді орнына қайтару үшін «Терезе» мәзірінен «Панельдердің орнын қалпына келтіру» пәрменін таңда.'}</p>
        <p>{ru ? 'Серые команды зависят от открытой лаборатории, выбранного объекта и состояния проекта. Наведи указатель на команду, чтобы увидеть подсказку.' :
          'Сұр пәрмендер ашық зертханаға, таңдалған нысанға және жоба күйіне байланысты. Кеңесті көру үшін меңзерді пәрменге апар.'}</p>
      </>}
      {sheet === 'shortcuts' && <>
        <p>{ru ? 'Стрелки перемещают фокус. Enter выбирает, Esc закрывает меню. При вводе текста работают команды самого поля.' :
          'Көрсеткі пернелері фокусты жылжытады. Enter таңдайды, Esc мәзірді жабады. Мәтін енгізгенде өрістің өз пәрмендері істейді.'}</p>
        <dl>
          <dt>{ru ? 'Перейти к меню' : 'Мәзірге өту'}</dt><dd>F10</dd>
          <dt>{spaces}</dt><dd>Ctrl+PageUp / PageDown</dd>
          <dt>{ru ? 'Меню вкладки' : 'Қойынды мәзірі'}</dt><dd>Shift+F10</dd>
          {shortcutKeys.filter(key => effective[key]).map(key =>
            <div key={key}><dt>{commands[key][lang]}</dt><dd>{shortcuts[key]}</dd></div>)}
          {sceneKeys.map(([name, keys]) => <div key={keys}><dt>{name}</dt><dd>{keys}</dd></div>)}
        </dl>
      </>}
      {sheet === 'about' && <>
        <p><strong>BAĞYT Studio</strong></p>
        <p>{ru ? 'Среда для учебных проектов по астрономии, инженерии и искусственному интеллекту.' :
          'Астрономия, инженерия және жасанды интеллект бойынша оқу жобаларына арналған орта.'}</p>
        <p>{ru ? 'Сейчас открыто: ' : 'Қазір ашық: '}<bdi>{title}</bdi></p>
      </>}
      <button type="button" onClick={() => dialog.current?.close()}>{commands.close[lang]}</button>
    </dialog>}
  </header>
}
