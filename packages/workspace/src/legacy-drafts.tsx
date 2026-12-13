import {useMemo} from 'react'
import type {Project} from '@bagyt/project-domain'
import {isTitleField, readDrafts, removeExact, stillCurrent, titleSlot, writeDraft} from './local-draft-store'
import type {Check, DraftTool} from './local-draft-store'
import {isGuideDraft} from './guide-model'
import {lightDraft} from './light-model'
import {roomFields} from './v1-plan-room'

type Tool = 'guide' | 'light' | 'plan'
export type LegacyResume = {
  key: string
  tool: Tool
  titleOnly: boolean
  current: () => boolean
  transfer: (slot: string, target: Project) => boolean
}

// A direct link can be edited before it has a single shelf revision. Starting
// another project must not strand that copy behind the remembered active slot.
function find<T>(slot: string, field: DraftTool, tool: Tool, valid: Check<T>,
  baseline: (project: Project) => unknown): LegacyResume[] {
  const location=(key:string)=>field==='title'?titleSlot(key,tool):key
  return readDrafts(location(slot),field,valid).entries.map(entry=>({
    key: entry.key, tool, titleOnly: field==='title', current: ()=>stillCurrent(entry),
    transfer(destination, target) {
      const base = baseline(target)
      if (!valid(base) || !stillCurrent(entry)) return false
      const moved = writeDraft(location(destination),field,valid,{base,value:entry.value},null)
      if (!moved || !stillCurrent(moved)) return false
      return removeExact(entry)
    }
  }))
}

type Props = {
  slot: string
  lang: 'ru' | 'kk'
  occupied: boolean
  disabled: boolean
  label: (tool: Tool) => string
  onOpen: (draft: LegacyResume) => void
}

export function LegacyDrafts({slot,lang,occupied,disabled,label,onOpen}: Props) {
  const entries = useMemo(()=>[
    ...(['guide','light','plan'] as const).flatMap(tool=>find(slot,'title',tool,isTitleField,p=>p.title)),
    ...find(slot,'guide','guide',isGuideDraft,p=>p.extensions?.['audio-guide-v1']),
    ...find(slot,'light','light',lightDraft,p=>p.extensions?.['light-theatre-v1']),
    ...find(slot,'plan-room','plan',roomFields,p=>'room' in p?
      {width:String(p.room.width),depth:String(p.room.depth)}:null)
  ],[slot])
  if (!entries.length) return null
  const ru = lang==='ru'
  const action = occupied
    ? (ru?'Перенести в новую работу':'Жаңа жұмысқа көшіру')
    : (ru?'Открыть черновик':'Нобайды ашу')
  return <section className="local-draft" data-legacy-drafts="" data-i18n-status={ru?undefined:'kk_review_pending'}>
    <strong>{ru?'Не применено к проекту':'Жобаға енгізілмеген'}</strong>
    <p>{occupied
      ? (ru?'Сохранённая версия останется на месте. В новой работе ты сам решишь, применить ли черновик.':'Сақталған нұсқа өзгермейді. Нобайды жаңа жұмысқа енгізу-енгізбеуді өзің шешесің.')
      : (ru?'Эти правки пока хранятся только на этом устройстве.':'Бұл өзгерістер әзірше тек осы құрылғыда сақталады.')}</p>
    <div className="local-draft-actions">
      {entries.map((draft,i)=><button key={draft.key} className="v1-btn" type="button"
        data-legacy-draft={draft.tool} disabled={disabled} onClick={()=>onOpen(draft)}>
        {action} · {label(draft.tool)}{draft.titleOnly&&(ru?' · Название':' · Атауы')}{entries.length>1?' · '+(i+1):''}
      </button>)}
    </div>
  </section>
}
