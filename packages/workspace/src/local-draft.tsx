import {useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import {readDrafts, removeExact, stillCurrent, writeDraft} from './local-draft-store'
import type {Check, DraftEntry, DraftTool, WorkingCopy} from './local-draft-store'
import './local-draft.css'

type Lang = 'ru' | 'kk'
const labels = {
  ru: {
    guide: 'Остался черновик аудиогида',
    light: 'Остался черновик сцены',
    'plan-room': 'Остались новые размеры помещения',
    title: 'Осталось новое название',
    'path-note': 'Остался черновик личной заметки',
    spatial: 'Остался черновик инженерной сцены',
    'knowledge-notebook': 'Остался черновик тетради',
    'astro-research': 'Остался черновик наблюдений',
    'int-research': 'Остался черновик опыта с данными',
    'motion-lab': 'Остался черновик геометрии',
    noteDetail: 'Заметка не меняется, пока ты не нажмёшь «Сохранить заметку».',
    noteChanged: 'Сохранённая заметка изменилась. Восстанови черновик, чтобы сравнить тексты.',
    detail: 'Правки только на этом устройстве. Восстановление не изменит сохранённую работу.',
    changed: 'Работа уже изменилась. Восстанови черновик для сравнения, не заменяя сохранённую версию.',
    restore: 'Восстановить', discard: 'Отбросить', choose: 'Выбери черновик',
    unavailable: 'Не удалось открыть черновики.',
    unsupported: 'Один из черновиков не читается. Его не изменяли.',
    failed: 'Черновик не обновился. Не закрывай окно: примени правки или скопируй их.',
    stale: 'В другой вкладке черновик изменился. Проверь, какая версия нужна.'
  },
  // kk_review_pending
  kk: {
    guide: 'Аудиогидтің нобайы бар',
    light: 'Сахнаның нобайы бар',
    'plan-room': 'Бөлменің жаңа өлшемдері бар',
    title: 'Жаңа атау бар',
    'path-note': 'Жеке жазбаның нобайы бар',
    spatial: 'Инженерлік көріністің нобайы бар',
    'knowledge-notebook': 'Дәптер нобайы бар',
    'astro-research': 'Бақылау нобайы бар',
    'int-research': 'Деректер тәжірибесінің нобайы бар',
    'motion-lab': 'Геометрия нобайы бар',
    noteDetail: '«Жазбаны сақтау» түймесін басқанға дейін сақталған жазба өзгермейді.',
    noteChanged: 'Сақталған жазба өзгерді. Мәтіндерді салыстыру үшін нобайды қалпына келтір.',
    detail: 'Өзгерістер тек осы құрылғыда. Нобайды қалпына келтірсең, сақталған жұмыс өзгермейді.',
    changed: 'Жұмыс өзгерді. Сақталған нұсқаны ауыстырмай, салыстыру үшін нобайды қалпына келтір.',
    restore: 'Қалпына келтіру', discard: 'Алып тастау', choose: 'Нобайды таңда',
    unavailable: 'Нобайларды ашу мүмкін болмады.',
    unsupported: 'Бір нобайды оқу мүмкін болмады. Ол өзгеріссіз қалды.',
    failed: 'Нобай жаңартылмады. Терезені жаппай, өзгерістерді жобаға енгіз немесе көшіріп ал.',
    stale: 'Нобай басқа қойындыда өзгерді. Қай нұсқа қажет екенін тексер.'
  }
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

// Mount the editor with key={draftSlot}. Only explicit Apply calls the
// project store. A journal receipt belongs to one particular submitted input,
// not a global "saved" indicator, which may refer to a different write.
export function useLocalDraft<T>(slot: string, tool: DraftTool, clean: T | null, valid: Check<T>) {
  const read = () => readDrafts(slot, tool, valid)
  const [found, setFound] = useState(read)
  const [choice, setChoice] = useState('')
  const [problem, setProblem] = useState<'failed' | 'stale' | null>(null)
  const [draft, setDraft] = useState<WorkingCopy<T> | null>(null)
  const held = useRef<DraftEntry<T> | null>(null)
  const candidate = found.entries.find(e => e.key === choice) ?? found.entries[0]
  const conflict = !!draft && !same(draft.base, clean)

  function discard() {
    if (held.current && !removeExact(held.current)) {
      setProblem('failed')
      return false
    }
    held.current = null
    setDraft(null)
    setProblem(null)
    return true
  }

  function edit(value: T) {
    if (candidate || clean === null) return false
    const base = draft?.base ?? clean
    if (same(value, base) && !conflict && discard()) return false
    const work = {base, value}
    const record = writeDraft(slot, tool, valid, work, held.current)
    if (record) held.current = record
    setProblem(record ? null : 'failed')
    setDraft(work)
    return true
  }

  // Capture the receipt before starting asynchronous work. Atlas trials
  // create a new project; keep the trial editable if that creation fails.
  function acknowledgment() {
    const receipt = held.current
    return () => {
      if (receipt && !removeExact(receipt)) setProblem('failed')
    }
  }

  function submit(enqueue: (ack: () => void) => boolean) {
    if (candidate || conflict) return false
    const accepted = enqueue(acknowledgment())
    if (!accepted) return false
    // Detach, don't erase: the next edit must never share the pending receipt.
    held.current = null
    setDraft(null)
    return true
  }

  function notice(lang: Lang, onRestore?: (value: T) => void) {
    const t = labels[lang]
    const message = problem ?? found.issue
    if (!candidate && !message) return null
    const refresh = () => {
      setChoice('')
      setFound(read())
    }
    const decide = (restore: boolean) => {
      if (!candidate) return
      if (!stillCurrent(candidate)) {
        setProblem('stale')
        refresh()
        return
      }
      setProblem(null)
      if (!restore) {
        if (!removeExact(candidate)) setProblem('failed')
        refresh()
        return
      }
      held.current = candidate
      setDraft({base: candidate.base, value: candidate.value})
      setFound({...found, entries: []})
      onRestore?.(candidate.value)
    }
    return <section className="local-draft" aria-label={t[tool]}
      data-i18n-status={lang === 'kk' ? 'kk_review_pending' : undefined}>
      {candidate && <div data-draft-prompt={tool}>
        <strong>{t[tool]}</strong>
        <p>{tool==='path-note' ? (same(candidate.base,clean) ? t.noteDetail : t.noteChanged) :
          same(candidate.base, clean) ? t.detail : t.changed}</p>
        {found.entries.length > 1 && <label>{t.choose}
          <select value={candidate.key} onChange={e => setChoice(e.target.value)}>
            {found.entries.map((e,i) => <option key={e.key} value={e.key}>
              {i + 1} · {new Date(e.at).toLocaleString(lang === 'kk' ? 'kk-KZ' : 'ru-KZ')}
            </option>)}
          </select>
        </label>}
        <div className="local-draft-actions">
          <button type="button" className="btn solid" data-draft-restore onClick={() => decide(true)}>{t.restore}</button>
          <button type="button" className="btn secondary" data-draft-discard onClick={() => decide(false)}>{t.discard}</button>
        </div>
      </div>}
      {message && <p role="alert" data-draft-warning={message}>{t[message]}</p>}
    </section>
  }
  return {draft, conflict, pending: !!candidate, notice, edit, discard, submit, acknowledgment}
}

// Session history for the two explicit-Apply studios. Historical values pass
// through the same recovery journal as edits: undo never rolls back a saved
// revision behind the user's back. Text fields retain their native shortcuts.
export function useDraftSteps<T>(lang:Lang, value:T|null, selection:number, locked:boolean,
  write:(next:T)=>void, select:(index:number)=>void) {
  type Step={value:T; selection:number}
  const [past,setPast]=useState<Step[]>([])
  const [future,setFuture]=useState<Step[]>([])
  const group=useRef<{pointer:number|null; started:boolean}|null>(null)
  const close=()=>{group.current=null}
  const reset=()=>{close();setPast([]);setFuture([])}
  function edit(next:T) {
    if(!value||same(value,next))return
    if(!group.current?.started) {
      if(group.current)group.current.started=true
      setPast(old=>[...old.slice(-31),{value,selection}])
      setFuture([])
    }
    write(next)
  }
  function step(redo:boolean) {
    const target=(redo?future:past).at(-1)
    if(!target||!value||locked||group.current?.pointer!=null)return
    close()
    const here={value,selection}
    if(redo){setFuture(future.slice(0,-1));setPast([...past,here])}
    else {setPast(past.slice(0,-1));setFuture([...future,here])}
    write(target.value)
    select(target.selection)
  }
  function keys(event:KeyboardEvent) {
    if(event.defaultPrevented||event.nativeEvent.isComposing||event.altKey||!(event.ctrlKey||event.metaKey)||
      (event.target as HTMLElement).closest('input:not([type=range]),textarea,[contenteditable]'))return
    if(event.code==='KeyZ')step(event.shiftKey)
    else if(event.code==='KeyY'&&!event.shiftKey)step(true)
    else return
    event.preventDefault()
  }
  function end(event:PointerEvent){if(group.current?.pointer===event.pointerId)close()}
  const bindings={
    onKeyDown:keys,
    onFocusCapture:(event:{target:EventTarget})=>{
      if((event.target as HTMLElement).matches('textarea,input:not([type])'))group.current={pointer:null,started:false}
    },
    onBlurCapture:()=>{if(group.current?.pointer===null)close()},
    onPointerDownCapture:(event:PointerEvent)=>{
      if(!event.isPrimary||event.button!==0)return
      const target=event.target as HTMLElement
      if(target.matches('canvas,input[type=range]'))group.current={pointer:event.pointerId,started:false}
      else if(!target.matches('textarea,input:not([type])'))close()
    },
    onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end
  }
  const undo=lang==='ru'?'Отменить':'Болдырмау', redo=lang==='ru'?'Повторить':'Қайталау'
  const buttons=<div className="studio-history" role="group" aria-label={lang==='ru'?'Правки':'Өзгерістер'}>
    <button type="button" data-edit-undo disabled={locked||!past.length} onClick={()=>step(false)}
      aria-label={undo} title={undo+' · Ctrl+Z'} aria-keyshortcuts="Control+Z Meta+Z">↶</button>
    <button type="button" data-edit-redo disabled={locked||!future.length} onClick={()=>step(true)}
      aria-label={redo} title={redo+' · Ctrl+Shift+Z'} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y">↷</button>
  </div>
  return {buttons,bindings,edit,reset,close}
}
