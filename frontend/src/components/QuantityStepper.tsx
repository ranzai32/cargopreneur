import { cn, wholeNumber } from '../lib/format'

/** Minus, a typed number, plus. The value is text so the field can be cleared while typing. */
export function QuantityStepper({
  id,
  label,
  unit,
  value,
  onChange,
  error,
  disabled = false,
}: {
  id: string
  /** Read by screen readers; the visible heading sits next to the stepper. */
  label: string
  unit: string
  value: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
}) {
  const count = wholeNumber(value)
  const button = 'size-12 shrink-0 cursor-pointer text-2xl leading-none text-accent-700 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div>
      <div
        role="group"
        aria-label={label}
        className={cn('inline-flex items-center overflow-hidden rounded-[10px] border bg-white focus-within:border-accent-700', error ? 'border-danger' : 'border-control-line')}
      >
        <button type="button" aria-label={`One ${unit} less`} disabled={disabled || (count ?? 1) <= 1} onClick={() => onChange(String((count ?? 2) - 1))} className={cn(button, 'focus-visible:-outline-offset-3')}>
          −
        </button>
        <input
          id={id}
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          aria-label={label}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="no-spin h-12 w-16 bg-white text-center text-xl font-bold tabular-nums text-ink focus-visible:-outline-offset-3"
        />
        <button type="button" aria-label={`One ${unit} more`} disabled={disabled} onClick={() => onChange(String((count ?? 0) + 1))} className={cn(button, 'focus-visible:-outline-offset-3')}>
          +
        </button>
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-base text-danger">{error}</p>}
    </div>
  )
}
