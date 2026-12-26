import { useEffect, useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { api } from '../lib/api'

type Status = 'idle' | 'searching' | 'ready' | 'failed'

/**
 * City picker backed by OpenStreetMap. `onChange` receives a city only once it
 * is picked from the list, and an empty string while the text is just typed.
 * If the lookup is unavailable, the typed text is accepted so the form still works.
 */
export function RegionField({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string
  label: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  const listId = useId()
  const [text, setText] = useState(value)
  const [items, setItems] = useState<string[]>([])
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<Status>('idle')

  const query = text.trim()
  const picked = value !== '' && value === text

  useEffect(() => {
    if (picked || query.length < 3) return
    let cancel = false
    const timer = window.setTimeout(() => {
      setStatus('searching')
      api.regions(query)
        .then((result) => {
          if (cancel) return
          setItems(result.items)
          setActive(-1)
          setStatus('ready')
        })
        .catch(() => {
          if (cancel) return
          setStatus('failed')
          onChange(query)
        })
    }, 400)
    return () => {
      cancel = true
      window.clearTimeout(timer)
    }
  }, [query, picked])

  function type(next: string) {
    setText(next)
    setItems([])
    setActive(-1)
    setOpen(true)
    setStatus('idle')
    onChange('')
  }

  function pick(item: string) {
    setText(item)
    setItems([])
    setActive(-1)
    setOpen(false)
    setStatus('idle')
    onChange(item)
  }

  const showList = open && items.length > 0

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!showList) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((active + 1) % items.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(active <= 0 ? items.length - 1 : active - 1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      pick(items[Math.max(active, 0)])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  let hint = 'Type at least 3 letters, then choose your city from the list.'
  if (status === 'searching') hint = 'Searching…'
  else if (status === 'ready' && items.length === 0) hint = 'No city found. Check the spelling or type the full name.'
  else if (status === 'failed') hint = 'City search is unavailable right now, so your text will be used as typed.'

  return (
    <div className="relative">
      <label className="block" htmlFor={id}>
        <span className="text-sm font-semibold text-ink-900">{label}</span>
        <input
          id={id}
          value={text}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error ${id}-hint` : `${id}-hint`}
          autoComplete="off"
          className={`mt-1.5 h-11 w-full rounded-md border bg-white px-3 text-base text-ink-900 ${error ? 'border-danger' : 'border-ink-300'}`}
          onChange={(event) => type(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
        />
      </label>
      {showList && (
        // Keep focus in the input, so the blur does not close the list before the click.
        <div className="absolute z-10 mt-1 w-full rounded-md border border-ink-300 bg-white py-1 shadow-sm" onMouseDown={(event) => event.preventDefault()}>
          <ul id={listId} role="listbox" aria-label={label} className="max-h-60 overflow-auto">
            {items.map((item, index) => (
              <li
                key={item}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={`cursor-pointer px-3 py-2 text-sm text-ink-900 hover:bg-ink-100 ${index === active ? 'bg-ink-100' : ''}`}
                onClick={() => pick(item)}
              >
                {item}
              </li>
            ))}
          </ul>
          <p className="px-3 py-1 text-xs text-ink-600">© OpenStreetMap</p>
        </div>
      )}
      <p id={`${id}-hint`} role="status" className="mt-1 text-xs text-ink-600">{hint}</p>
      {error && (
        <span id={`${id}-error`} className="mt-1 block text-sm text-danger">
          {error}
        </span>
      )}
    </div>
  )
}
