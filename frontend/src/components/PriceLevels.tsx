import { cn, formatMoney, formatQuantity } from '../lib/format'

export type TierDraft = { minQty: string; unitPrice: string }

export const emptyTier = (minQty = ''): TierDraft => ({ minQty, unitPrice: '' })

/** Drafts from saved tiers, smallest quantity first. */
export function draftsFrom(tiers: Array<{ minQty: number; unitPrice: number }> | undefined): TierDraft[] {
  if (!tiers || tiers.length === 0) return [emptyTier('10')]
  return [...tiers]
    .sort((a, b) => a.minQty - b.minQty)
    .map((tier) => ({ minQty: String(tier.minQty), unitPrice: String(tier.unitPrice) }))
}

/** Sorted, numeric tiers ready to send. */
export function tiersFrom(drafts: TierDraft[]) {
  return [...drafts]
    .map((tier) => ({ minQty: Number(tier.minQty), unitPrice: Number(tier.unitPrice) }))
    .sort((a, b) => a.minQty - b.minQty)
}

/**
 * Checks the drafts and returns errors keyed like the API's
 * (priceTiers, priceTiers.N.minQty, priceTiers.N.unitPrice). Sort the drafts
 * with sortDrafts first so the indexes match what is sent.
 */
export function validateTiers(drafts: TierDraft[]): Record<string, string> {
  const errors: Record<string, string> = {}
  if (drafts.length === 0) errors.priceTiers = 'Add at least one price'
  const seen = new Set<number>()
  drafts.forEach((tier, index) => {
    const minQty = Number(tier.minQty)
    if (tier.minQty.trim() === '' || !Number.isInteger(minQty) || minQty < 1) {
      errors[`priceTiers.${index}.minQty`] = 'Enter a whole number of at least 1'
    } else if (seen.has(minQty)) {
      errors.priceTiers = 'Each quantity can only be used once'
    } else {
      seen.add(minQty)
    }
    const unitPrice = Number(tier.unitPrice)
    if (tier.unitPrice.trim() === '' || Number.isNaN(unitPrice) || unitPrice < 0) {
      errors[`priceTiers.${index}.unitPrice`] = 'Enter a price of 0 or more'
    }
  })
  return errors
}

/** Puts complete rows in quantity order; half-filled rows keep their place at the end. */
export function sortDrafts(drafts: TierDraft[]): TierDraft[] {
  const complete = drafts.filter((tier) => tier.minQty.trim() !== '' && !Number.isNaN(Number(tier.minQty)))
  const incomplete = drafts.filter((tier) => !complete.includes(tier))
  return [...complete.sort((a, b) => Number(a.minQty) - Number(b.minQty)), ...incomplete]
}

/**
 * Wholesale pricing: either one price from a minimum quantity, or volume
 * discounts where bigger orders pay less per unit.
 */
export function PriceLevels({
  id,
  tiers,
  onChange,
  errors,
  unit,
  retailPrice,
}: {
  id: string
  tiers: TierDraft[]
  onChange: (tiers: TierDraft[]) => void
  errors: Record<string, string>
  unit: string
  retailPrice: string
}) {
  const volume = tiers.length > 1
  const unitWord = unit.trim() || 'unit'
  const retail = Number(retailPrice)
  const preview = tiersFrom(tiers.filter((tier) => tier.minQty.trim() !== '' && tier.unitPrice.trim() !== '' && Number(tier.minQty) >= 1))
  const warnings = priceWarnings(preview, retailPrice.trim() === '' ? null : retail)

  function update(index: number, key: keyof TierDraft, value: string) {
    onChange(tiers.map((tier, i) => (i === index ? { ...tier, [key]: value } : tier)))
  }

  function chooseOnePrice() {
    onChange([sortDrafts(tiers)[0] ?? emptyTier('10')])
  }

  function chooseVolume() {
    if (volume) return
    const first = tiers[0] ?? emptyTier('10')
    const next = Number(first.minQty) >= 1 ? String(Number(first.minQty) * 2) : ''
    onChange([first, emptyTier(next)])
  }

  function addLevel() {
    const largest = Math.max(0, ...tiers.map((tier) => Number(tier.minQty) || 0))
    onChange([...tiers, emptyTier(largest > 0 ? String(largest * 2) : '')])
  }

  return (
    <fieldset className="grid gap-3 rounded-lg border border-ink-200 p-4">
      <legend className="px-1 text-sm font-semibold text-ink-900">Wholesale price</legend>

      <div role="radiogroup" aria-label="Pricing" className="grid gap-2 sm:grid-cols-2">
        <PricingChoice
          checked={!volume}
          title="One price"
          detail="The same price per unit from the minimum order."
          onSelect={chooseOnePrice}
        />
        <PricingChoice
          checked={volume}
          title="Volume discounts"
          detail="Bigger pooled orders pay less per unit."
          onSelect={chooseVolume}
        />
      </div>

      {errors.priceTiers && <p className="text-sm text-danger">{errors.priceTiers}</p>}

      <ol className="grid gap-2">
        {tiers.map((tier, index) => (
          <li key={index} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2 rounded-md bg-ink-50 p-3">
            <label className="block text-xs font-semibold text-ink-700" htmlFor={`${id}-qty-${index}`}>
              {volume ? (index === 0 ? `Minimum order (${unitWord}s)` : `From (${unitWord}s)`) : `Minimum order (${unitWord}s)`}
              <input
                id={`${id}-qty-${index}`}
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={tier.minQty}
                onChange={(event) => update(index, 'minQty', event.target.value)}
                onBlur={() => volume && onChange(sortDrafts(tiers))}
                className={cn('mt-1 h-10 w-full rounded-md border bg-white px-3 text-base font-normal text-ink-900', errors[`priceTiers.${index}.minQty`] ? 'border-danger' : 'border-ink-300')}
              />
              {errors[`priceTiers.${index}.minQty`] && <span className="mt-1 block font-normal text-danger">{errors[`priceTiers.${index}.minQty`]}</span>}
            </label>
            <label className="block text-xs font-semibold text-ink-700" htmlFor={`${id}-price-${index}`}>
              Price per {unitWord}
              <input
                id={`${id}-price-${index}`}
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={tier.unitPrice}
                onChange={(event) => update(index, 'unitPrice', event.target.value)}
                className={cn('mt-1 h-10 w-full rounded-md border bg-white px-3 text-base font-normal text-ink-900', errors[`priceTiers.${index}.unitPrice`] ? 'border-danger' : 'border-ink-300')}
              />
              {errors[`priceTiers.${index}.unitPrice`] && <span className="mt-1 block font-normal text-danger">{errors[`priceTiers.${index}.unitPrice`]}</span>}
            </label>
            {volume && tiers.length > 2 ? (
              <button
                type="button"
                aria-label={`Remove price level ${index + 1}`}
                onClick={() => onChange(tiers.filter((_, i) => i !== index))}
                className="mt-6 flex size-10 items-center justify-center rounded-md text-lg font-bold text-ink-600 hover:bg-ink-200"
              >
                ×
              </button>
            ) : (
              <span className="size-10" aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>

      {volume && (
        <button type="button" onClick={addLevel} className="w-fit text-sm font-semibold text-accent-800">
          + Add a price level
        </button>
      )}

      {preview.length > 0 && (
        <div className="rounded-md border border-ink-200 bg-white p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">Buyers will see</p>
          <ul className="mt-1.5 grid gap-1 text-sm text-ink-900">
            {preview.map((tier, index) => (
              <li key={tier.minQty} className="flex justify-between gap-3">
                <span>
                  {formatQuantity(tier.minQty, unitWord)}+{index === 0 ? ' · minimum' : ''}
                </span>
                <span className="font-semibold tabular-nums">{formatMoney(tier.unitPrice)} / {unitWord}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-600">
            The pool must reach {formatQuantity(preview[0].minQty, unitWord)} before anyone pays.
            {preview.length > 1 && ' Once it reaches a bigger level, everyone in the pool pays that lower price.'}
          </p>
        </div>
      )}

      {warnings.map((warning) => (
        <p key={warning} className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">{warning}</p>
      ))}
    </fieldset>
  )
}

function PricingChoice({ checked, title, detail, onSelect }: { checked: boolean; title: string; detail: string; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        'rounded-md border p-3 text-left',
        checked ? 'border-accent-700 bg-accent-50 ring-1 ring-accent-700' : 'border-ink-300 bg-white hover:border-ink-400',
      )}
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-ink-950">
        <span className={cn('size-4 rounded-full border-2', checked ? 'border-accent-700 bg-accent-700 shadow-[inset_0_0_0_2px_white]' : 'border-ink-400')} aria-hidden="true" />
        {title}
      </span>
      <span className="mt-1 block text-xs text-ink-700">{detail}</span>
    </button>
  )
}

function priceWarnings(tiers: Array<{ minQty: number; unitPrice: number }>, retail: number | null): string[] {
  const warnings: string[] = []
  for (let i = 1; i < tiers.length; i += 1) {
    if (tiers[i].unitPrice >= tiers[i - 1].unitPrice) {
      warnings.push(`The price from ${tiers[i].minQty} is not lower than from ${tiers[i - 1].minQty}. Bigger orders usually pay less.`)
      break
    }
  }
  if (retail !== null && retail > 0 && tiers.some((tier) => tier.unitPrice > retail)) {
    warnings.push('A wholesale price is higher than the retail price. Buyers would save nothing.')
  }
  return warnings
}
