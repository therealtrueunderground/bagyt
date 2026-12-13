import {useLayoutEffect, useRef, useState} from 'react'

// Only versioned model inputs, never project contents or navigation history.
// The caller keys the component by topic and gives replays no storage key.
function read<T>(key: string | undefined, valid: (input: unknown) => input is T) {
  if (!key) return
  try {
    const raw = sessionStorage.getItem(key)
    if (raw === null) return {raw}
    const value: unknown = raw.length <= 1024 ? JSON.parse(raw) : undefined
    if (valid(value)) return {raw, value}
  } catch { /* Keep unavailable, malformed or newer data untouched. */ }
}

export function useTabView<T>(
  topic: string | undefined, initial: T, valid: (input: unknown) => input is T, fresh = false,
) {
  const key = topic ? 'bagyt:atlas-view:v1:' + topic : undefined
  const [entry] = useState(() => read(key, valid))
  const [value, setValue] = useState<T>(() => !fresh && entry?.value !== undefined ? entry.value : initial)
  const [temporary, setTemporary] = useState(!!key && !entry)
  const previous = useRef(entry?.raw)
  const start = useRef(value)

  useLayoutEffect(() => {
    if (!key || temporary || previous.current === undefined) return
    // A new authored link starts at its declared topic. A reload is not a
    // new link. Do not write untouched defaults or replace unknown records.
    const next = value === start.current ? (fresh ? null : entry?.raw) : JSON.stringify(value)
    if (next === previous.current || next === undefined) return
    try {
      if (valid(value) && sessionStorage.getItem(key) === previous.current) {
        if (next === null) sessionStorage.removeItem(key)
        else sessionStorage.setItem(key, next)
        previous.current = next
        return
      }
    } catch { /* No storage is required to keep using the model. */ }
    setTemporary(true)
  }, [key, value, entry, fresh, valid, temporary])
  return [value, setValue, temporary] as const
}
