import { useEffect, useState } from 'react'
import { useAppState } from '../lib/app-state'
import { cn } from '../lib/format'

const controlClass = 'mt-1.5 h-11 w-full rounded-md border border-ink-300 bg-white px-3 text-base text-ink-900'

/**
 * Category input: pick an existing category from the list or the quick
 * buttons, or type a new one. Typing an existing name in different letter
 * case uses the existing spelling, so the catalog doesn't get duplicates.
 */
export function CategoryField({
  id,
  value,
  error,
  onChange,
}: {
  id: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  const { loadCategories } = useAppState()
  const [categories, setCategories] = useState<Array<{ name: string; count: number }>>([])

  useEffect(() => {
    let cancel = false
    loadCategories()
      .then((items) => {
        if (!cancel) setCategories(items)
      })
      .catch(() => undefined)
    return () => {
      cancel = true
    }
  }, [loadCategories])

  const popular = [...categories].sort((a, b) => b.count - a.count).slice(0, 8)
  const typed = value.trim().toLowerCase()
  const isNew = typed !== '' && !categories.some((item) => item.name.toLowerCase() === typed)

  function matchExisting(raw: string) {
    const found = categories.find((item) => item.name.toLowerCase() === raw.trim().toLowerCase())
    return found ? found.name : raw
  }

  return (
    <div>
      <label className="block" htmlFor={id}>
        <span className="text-sm font-semibold text-ink-900">Category</span>
        <input
          id={id}
          list={`${id}-options`}
          value={value}
          autoComplete="off"
          placeholder="Choose from the list or type a new one"
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint`}
          className={cn(controlClass, error && 'border-danger')}
          onChange={(event) => onChange(event.target.value)}
          onBlur={(event) => onChange(matchExisting(event.target.value).trim())}
        />
      </label>
      <datalist id={`${id}-options`}>
        {categories.map((item) => (
          <option key={item.name} value={item.name}>{`${item.count} products`}</option>
        ))}
      </datalist>
      <p id={`${id}-hint`} className="mt-1 text-xs text-ink-600">
        One category per product. {isNew ? `"${value.trim()}" will be a new category.` : 'Buyers browse the catalog by category.'}
      </p>
      {popular.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Existing categories">
          {popular.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => onChange(item.name)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-xs font-semibold',
                item.name === value ? 'border-accent-700 bg-accent-700 text-white' : 'border-ink-300 bg-white text-ink-800 hover:border-ink-400',
              )}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  )
}

/** Tags are extra search words; this says so. */
export function TagsField({
  id,
  value,
  error,
  onChange,
}: {
  id: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <div>
      <label className="block" htmlFor={id}>
        <span className="text-sm font-semibold text-ink-900">Tags <span className="font-normal text-ink-600">(optional)</span></span>
        <input
          id={id}
          value={value}
          placeholder="e.g. nitrile, powder-free, medium"
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint`}
          className={cn(controlClass, error && 'border-danger')}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <p id={`${id}-hint`} className="mt-1 text-xs text-ink-600">
        Extra words buyers might search for, separated by commas. They help the product show up in search; buyers don't see them.
      </p>
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  )
}
