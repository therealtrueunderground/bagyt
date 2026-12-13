import { useEffect, useState } from 'react'
import { copy, entries, entryForQuery, modes, routeOrder, searchTerms, staleSuggestion, type Entry, type Path } from './copy'
import { assess, claimIds, isKnownArtifact, matches, maxText, ready, sourceIds, toggle, validText } from './model'
import type { Claim, EvidenceArtifact, KnownArtifact, Language, ReadingMode, Source } from './model'
import './journeys.css'
import { ComparePair, LearningSpace, Scale } from './discovery'

export type { EvidenceArtifact } from './model'
export { isKnownArtifact } from './model'
export { copy, modes, paths } from './copy'
export type { Path } from './copy'
export { related } from './connections'
export { fieldBrief } from './discovery'
export { isCharynRecord, type CharynRecord } from './v1-charyn'
export { atlasLenses } from './v1-atlas-content'
export type { V1AtlasProps } from './v1-atlas'
export { v1Node, searchV1, relatedV1, verifiedCurriculum } from './v1-graph'
export type { V1NodeId, V1Result, V1Tool, CurriculumLink } from './v1-graph'

export type ExploreProps = {
  lang: Language
  view: 'explore' | 'evidence' | 'library'
  mode: ReadingMode
  setMode: (mode: ReadingMode) => void
  open: (next: 'explore' | 'library' | Path) => void
  onPortfolio?: () => void
  resumeProject?: {title: string; open: () => void}
  sourceImage?: string
  discovery?: boolean
  savedArtifact: unknown
  saveArtifact: (artifact: EvidenceArtifact) => boolean | void
  setDirty?: (dirty: boolean) => void
}

/** Decorative prints only; quotes, provenance, dates and controls remain ordinary text. */
const printFor = {evidence:'poster', workshop:'plan', light:'light', guide:'guide',nature:'nature',print:'print'} as const
function Print({kind}: {kind: Source | typeof printFor[Path]}) {
  if(kind==='nature'||kind==='print')return <span aria-hidden="true" className="bj-print" data-print={kind}><i className="bj-cover-shape"/></span>
  if(kind === 'light' || kind === 'guide'){
    return <span aria-hidden="true" className="bj-print" data-print={kind}>
      {kind === 'light' ? <><i className="bj-halo"/><i className="bj-beam"/><i className="bj-silhouette"/><i className="bj-lamp"/></>
        : <><i className="bj-story"/><i className="bj-dialog"/><i className="bj-dialog bj-answer"/></>}
    </span>
  }
  return <span aria-hidden="true" className="bj-print" data-print={kind}>
    <span className="bj-sheet">
      {kind === 'plan' ? <><i className="bj-room"/><i className="bj-desk"/><i className="bj-plinth"/><i className="bj-tree"/></>
        : kind === 'diary' ? <><i className="bj-binding"/><i className="bj-ribbon"/></>
        : <><i className="bj-sun"/><i className="bj-hill"/><i className="bj-theatre"/><i className="bj-water"/></>}
    </span>
    <span className="bj-accessory"/>
  </span>
}

function ModeBar({lang, mode, setMode, view}: Pick<ExploreProps,'lang'|'mode'|'setMode'|'view'>) {
  const t = copy[lang]
  return <div className="bj-mode">
    <div role="group" aria-label={t.modeTitle}>
      {modes.map(m => <button key={m} type="button" data-mode={m}
        aria-pressed={m === mode} onClick={() => setMode(m)}>{t.modes[m]}</button>)}
    </div>
    <span role="status">{(view === 'evidence' ? t.evidenceHelp : t.help)[mode]}</span>
  </div>
}

function ExploreHome({lang, view, mode, savedArtifact, open, onPortfolio,discovery}: ExploreProps) {
  const library = view === 'library'
  const [query, setQuery] = useState('')
  const [chosen, setEntry] = useState<Entry>()
  const entry = chosen ?? (mode === 'studio' ? 'goal' : 'interest')
  const t = copy[lang]
  const existing = isKnownArtifact(savedArtifact) ? savedArtifact : undefined
  const found = routeOrder[library ? 'goal' : entry].filter(path => matches(query, searchTerms.get(path) ?? ''))
  const label = (key: Entry) => mode === 'guided' ? t.starts[key].easy : t.starts[key].name
  function search(value:string) {
    setQuery(value)
    // A direct subject or profession lookup should show how that role uses the tool.
    // The child can then change the lens without losing the query or the project.
    const exact = entryForQuery(value)
    if(exact || !value.trim()) setEntry(exact)
  }
  function pickSuggestion(value:string) {
    search(value)
    // The activating control disappears. Restore the local search focus, even
    // if a child collapsed the search panel before choosing an alternative.
    const input = document.getElementById('bj-query')
    const panel = input?.closest('details')
    if (panel) panel.open = true
    input?.focus()
  }
  return <>
    <div className="bj-orient">
      {!library && <>
      <div className="bj-entries" role="group" aria-label={t.start}>
        {entries.map(key => <button key={key} type="button" data-entry={key}
          aria-pressed={entry === key} aria-controls="bj-results" onClick={() => setEntry(key)}>{label(key)}</button>)}
      </div>
      <select data-entry-select="" aria-label={t.start} aria-controls="bj-results" value={entry}
        onChange={e => setEntry(e.currentTarget.value as Entry)}>
        {entries.map(key => <option key={key} value={key}>{label(key)}</option>)}
      </select>
      </>}
      <details className="bj-find" key={view} open={library || discovery || undefined}>
        <summary>{t.search}{query && ' · ' + found.length}</summary>
        <div className="bj-search" role="search" aria-label={t.find}>
          <label className="visually-hidden" htmlFor="bj-query">{t.find}</label>
          <div>
            <input id="bj-query" type="search" value={query} maxLength={96} placeholder={t.examples}
              autoComplete="off" aria-controls="bj-results" onChange={e => search(e.currentTarget.value)}/>
            {query && <button type="button" className="btn secondary"
              onClick={() => pickSuggestion('')}>{t.clear}</button>}
          </div>
        </div>
      </details>
    </div>
    {(library || (mode === 'compare' && found.length > 1)) && <div className="bj-shortcuts">
      {library && <button type="button" data-open="explore" onClick={() => open('explore')}>
        <span aria-hidden="true" className="bj-gridmark"/>{t.browse}
      </button>}
      {library && onPortfolio && <button type="button" data-open="projects" onClick={onPortfolio}>{t.portfolio} →</button>}
      {mode === 'compare' && <ComparePair lang={lang} choices={found} open={open}/>}
    </div>}
    <span className="visually-hidden" role="status" aria-atomic="true">
      {library ? t.library : t.starts[entry].name} · {t.found}: {found.length}
    </span>
    <div id="bj-results" className={library ? 'bj-paths bj-tools' : 'bj-paths'} data-start={library ? 'library' : entry}>
      {found.map(path => {
        const r = t.routes[path]
        const link = t.starts[entry].links[path]
        return <button key={path} type="button" className="bj-path" data-journey={path} data-tool={library ? path : undefined} onClick={() => open(path)}>
          <Print kind={printFor[path]}/>
          <span className="bj-caption">
            <span className="bj-tag">{library ? r.output : r.topic}</span>
            <strong>{library ? r.tool : link.title}</strong>
            <span className="bj-lead">{mode === 'guided' ? (library ? t.starts.goal.links[path].try : link.try)
              : library ? r.goal : link.why}</span>
            {mode === 'studio' && <span className="bj-challenge">
              <b>{library ? t.starts.profession.links[path].title : r.tool}</b>{t.challenge[path]}
            </span>}
            <span className="bj-go">{r.action} <span aria-hidden="true">→</span></span>
            {path === 'evidence' && existing && <span className="bj-progress">{existing.confirmed ? t.inProject : t.draftInProject}</span>}
          </span>
        </button>
      })}
      {!found.length && <div className="bj-empty">
        <p role="status">{t.missing}</p>
        {routeOrder.interest.map(path => <button type="button" className="btn secondary" key={path}
          onClick={() => pickSuggestion(t.routes[path].tool)}>{t.routes[path].tool}</button>)}
        <button type="button" className="btn plain" onClick={() => pickSuggestion('')}>{t.showAll}</button>
      </div>}
    </div>
    {!library && entry === 'topic' && found.includes('workshop') && <Scale lang={lang}/>}
  </>
}

function Evidence({lang, mode, open, existing, saveArtifact, setDirty}: ExploreProps & {existing?: KnownArtifact}) {
  const t = copy[lang]
  const guided = mode === 'guided'
  const [selected, select] = useState<Source[]>(existing?.sources ?? [])
  const [claim, choose] = useState<Claim>(existing?.claim ?? 'uncertain')
  // Only suggestions follow the UI locale. Never translate, normalize or replace an author's work.
  const [handwritten, write] = useState<string | null>(existing?.text ?? null)
  const suggestion = t.examplesByClaim[claim]
  const text = handwritten ?? suggestion
  const dirty = existing ? existing.text !== text || existing.claim !== claim ||
    existing.sources.length !== selected.length || selected.some(id => !existing.sources.includes(id))
    : selected.length !== 0 || claim !== 'uncertain' || handwritten !== null
  useEffect(() => {
    setDirty?.(dirty)
    return () => setDirty?.(false)
  }, [dirty, setDirty])
  const assessment = assess(selected, claim)
  const stale = staleSuggestion(text, claim)
  const allowed = !stale && ready(text, selected, claim)
  const mark = existing && !dirty ? (existing.confirmed ? 'confirmed' : 'draft') : 'editing'
  function commit(confirmed: boolean) {
    if (!validText(text) || (confirmed && !allowed)) return
    const ok = saveArtifact({v:1, claim, text, sources:[...selected], confirmed})
    if (ok !== false) setDirty?.(false)
  }
  function source(id: Source) {
    const doc = t.sources[id]
    const chosen = selected.includes(id)
    return <button key={id} type="button" className="bj-source" data-source={id} aria-pressed={chosen}
      onClick={() => select(toggle(selected, id))}>
      <Print kind={id}/>
      <span className="bj-transcript">
        <strong>{doc.name}</strong>
        <span>{guided ? doc.cue : doc.quote}</span>
        {!guided && <span className="bj-origin">{doc.origin}</span>}
        {mode === 'studio' && <span className="bj-limit">{doc.limit}</span>}
      </span>
      <span className="bj-check" aria-hidden="true">{chosen ? '✓' : '+'}</span>
    </button>
  }
  return <>
    <div className="bj-table">
      <div>
        <h2>{guided ? t.together : t.select}</h2>
        {!guided && <p className="bj-lead">{mode === 'studio' ? t.deeper : t.compare}</p>}
        <div className="bj-sources" role="group" aria-label={t.select}>{sourceIds.map(source)}</div>
        <details>
          <summary>{t.hintTitle}</summary>
          <p>{t.hint}</p>
        </details>
      </div>
      <section className="bj-label">
        <h2>{t.statement}</h2>
        <div className="bj-claims" role="group" aria-label={t.statement}>
          {claimIds.map(id => <button key={id} type="button" data-claim={id} aria-pressed={id === claim}
            onClick={() => choose(id)}>{t.choice[id]}</button>)}
        </div>
        <div className="bj-result" role="status" aria-atomic="true" data-reason={assessment.reason}>
          {!guided && <b>{t.picked}: {selected.length} · {t.origins}: {assessment.origins}</b>}
          {assessment.duplicate && <p>{t.duplicate}</p>}
          <p>{t.reasoning[assessment.reason]}</p>
        </div>
        <div className="bj-sign">
          <span className="bj-tag">{t.label}</span>
          <p dir="auto">{text}</p>
          {selected.length > 0 && <small>{selected.map(id => t.sources[id].name).join(' · ')}</small>}
        </div>
        {stale && <div role="status">
          <p className="bj-note">{t.stale}</p>
          <p>{suggestion}</p>
          <button type="button" className="btn secondary" data-action="use-suggestion" onClick={() => write(null)}>{t.keep}</button>
        </div>}
        {(!guided || (handwritten !== null && text !== suggestion)) && <details key={mode}>
          <summary>{t.author}</summary>
          <textarea aria-label={t.author} dir="auto" rows={4} maxLength={maxText} value={text}
            onChange={e => write(e.currentTarget.value)}/>
          <small>{text.length}/{maxText} · {t.caution}</small>
          {!stale && text !== suggestion && <details>
            <summary>{t.change}</summary><p>{suggestion}</p>
            <button type="button" className="btn secondary" onClick={() => write(null)}>{t.keep}</button>
          </details>}
        </details>}
        <div className="bj-actions">
          <button className="btn solid" type="button" data-action="save-evidence" disabled={!allowed || mark === 'confirmed'}
            onClick={() => commit(true)}>{t.finish}</button>
          {!guided && <button className="btn secondary" type="button" data-action="save-draft"
            disabled={!dirty || !validText(text)} onClick={() => commit(false)}>{t.draft}</button>}
        </div>
        {!allowed && !stale && !guided && <p className="bj-note">{t.incomplete}</p>}
        <div role="status" className="bj-marker" data-evidence={mark}>
          {dirty ? t.pending : existing && (existing.confirmed ? t.inProject : t.draftInProject)}
        </div>
      </section>
    </div>
    <section className="bj-after">
      <div>
        <h2>{t.after}</h2>
        <p>{t.routes.workshop.goal}</p>
        <button className="btn solid" type="button" data-journey="workshop" onClick={() => open('workshop')}>
          {t.routes.workshop.action} <span aria-hidden="true">→</span>
        </button>
      </div>
      <p>{t.offline}</p>
    </section>
  </>
}

export function Explore(props: ExploreProps) {
  const {lang, mode, view, savedArtifact} = props
  const t = copy[lang]
  const home = view !== 'evidence'
  if (home && props.discovery) return <LearningSpace key={view} {...props}/>
  const library = view === 'library'
  const existing = isKnownArtifact(savedArtifact) ? savedArtifact : undefined
  return <div className="bj" data-reading={mode} data-catalog={home ? view : undefined} lang={lang}>
    <div className="bj-header">
      <div>
        <p className="bj-tag">{home ? t.invitation : t.dossier}</p>
        <h1>{library ? t.library : home ? t.title : t.question}</h1>
        <p className="bj-lead">{library ? t.libraryIntro : home ? t.intro : t.imaginary}</p>
      </div>
      <ModeBar {...props}/>
    </div>
    {home ? <ExploreHome key={view} {...props}/> : savedArtifact !== undefined && !existing
      ? <p role="status">{t.unsupported}</p>
      : <Evidence key={JSON.stringify(existing)} {...props} existing={existing}/>}
  </div>
}
