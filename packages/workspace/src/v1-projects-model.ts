import type {ShelfEntry} from '@bagyt/project-store'

type Lang = 'ru' | 'kk'
export type ProjectOrder = 'active' | 'asc' | 'desc'

const fold = (label:string, lang:Lang) => label.normalize('NFC').toLocaleLowerCase(lang)

// The shelf's enumeration order is not a date. Number duplicates before filtering
// so the same # suffix identifies a work in Global Search, Projects and My Path.
export function projectRows(entries:readonly ShelfEntry[], pins:readonly string[]) {
  const position = new Map(pins.map((slot,i)=>[slot,i]))
  const counts = new Map<string,number>()
  for (const {title} of entries) if (title!==null) counts.set(title,(counts.get(title)??0)+1)
  return entries.flatMap(({slot,title,revision},i)=>{
    if (title===null) return []
    const label = (counts.get(title)??0)>1 ? title+' · #'+(i+1) : title
    return [{slot,label,revision,pin:position.get(slot)}]
  })
}

export function matchingProjects(rows:ReturnType<typeof projectRows>, lang:Lang, query:string, pinned:boolean,
                                 order:ProjectOrder, activeSlot?:string) {
  const words = fold(query.trim(),lang).split(/\s+/u)
  const matches = rows.filter(row=>{
    if (pinned && row.pin===undefined) return false
    const label = fold(row.label,lang)
    return words.every(word=>label.includes(word))
  })
  const compare = new Intl.Collator(lang,{numeric:true,sensitivity:'accent'}).compare
  return matches.sort((a,b)=>{
    if (order==='active') {
      const first = Number(b.slot===activeSlot)-Number(a.slot===activeSlot)
      if (first) return first
    }
    return order==='desc' ? compare(b.label,a.label) : compare(a.label,b.label)
  })
}
