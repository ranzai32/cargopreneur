import type { ReactNode } from 'react'
import { cn, formatMoney, formatNumber, formatQuantity, pluralUnit } from '../lib/format'
import type { ApiPriceTier } from '../types/catalog'

// Beyond this the cells get too small to count, so a bar is used instead.
const maxCells = 100
const maxColumns = 40

type PoolProps = {
  mine: number
  others?: number
  minimum: number
  tiers: ApiPriceTier[]
  unit: string
  /** Show each tier's price next to its cells. */
  prices?: boolean
}

/**
 * The pool drawn on the dark panel: one cell per unit and one row per supplier
 * minimum, up to the highest price tier.
 */
export function PoolGrid({ mine, others = 0, minimum, tiers, unit, prices = false }: PoolProps) {
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty)
  const top = Math.max(minimum, sorted.at(-1)?.minQty ?? 0)
  const asCells = top <= maxCells && minimum <= maxColumns
  const collected = mine + others
  const label = `${formatNumber(collected)} of ${formatQuantity(minimum, unit)} needed for the minimum.${others > 0 && mine > 0 ? ` ${formatNumber(mine)} yours, ${formatNumber(others)} from other businesses.` : ''}`

  return (
    <div>
      <p className="sr-only">{label}</p>
      {asCells ? (
        <div className="grid gap-4">
          {(prices ? sorted : [{ minQty: top, unitPrice: 0 }]).map((tier, index) => {
            const from = prices && index > 0 ? sorted[index - 1].minQty : 0
            return (
              <div key={tier.minQty} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-5">
                <div aria-hidden="true" className="grid min-w-0 flex-1 gap-0.5 sm:gap-1" style={{ gridTemplateColumns: `repeat(${minimum}, minmax(0, 1fr))` }}>
                  {Array.from({ length: tier.minQty - from }, (_, offset) => {
                    const cell = from + offset
                    return <span key={cell} className={cn('aspect-square rounded-[3px] border', cellTone(cell, mine, collected, minimum))} />
                  })}
                </div>
                {prices && <TierLabel tier={tier} minimum={minimum} unit={unit} />}
              </div>
            )
          })}
        </div>
      ) : (
        <PoolBar mine={mine} collected={collected} top={top} tiers={sorted} minimum={minimum} unit={unit} prices={prices} />
      )}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-base text-on-brand-soft">
        {mine > 0 && <Legend swatch="border-pool-mine bg-pool-mine">Your {pluralUnit(unit)}</Legend>}
        {others > 0 && <Legend swatch="border-pool-others bg-pool-others">{mine > 0 ? 'Other businesses' : 'Already in the pool'}</Legend>}
        {asCells && collected < minimum && <Legend swatch="border-white">Needed for the minimum</Legend>}
      </div>
    </div>
  )
}

function cellTone(cell: number, mine: number, collected: number, minimum: number) {
  if (cell < mine) return 'border-pool-mine bg-pool-mine'
  if (cell < collected) return 'border-pool-others bg-pool-others'
  return cell < minimum ? 'border-white' : 'border-pool-empty'
}

function TierLabel({ tier, minimum, unit }: { tier: ApiPriceTier; minimum: number; unit: string }) {
  return (
    <p className="flex items-baseline gap-2 leading-tight tabular-nums sm:block sm:w-32">
      <strong className="text-xl">{formatMoney(tier.unitPrice)}</strong>
      <span className="block text-base text-on-brand-soft">at {tier.minQty === minimum ? `${formatNumber(tier.minQty)}, minimum` : formatQuantity(tier.minQty, unit)}</span>
    </p>
  )
}

function PoolBar({ mine, collected, top, tiers, minimum, unit, prices }: { mine: number; collected: number; top: number; tiers: ApiPriceTier[]; minimum: number; unit: string; prices: boolean }) {
  const scale = Math.max(top, collected)
  const percent = (value: number) => `${Math.min(100, (value / scale) * 100)}%`
  return (
    <div>
      <div aria-hidden="true" className="relative h-7 overflow-hidden rounded-md border border-white">
        <span className="absolute inset-y-0 left-0 bg-pool-others" style={{ width: percent(collected) }} />
        <span className="absolute inset-y-0 left-0 bg-pool-mine" style={{ width: percent(mine) }} />
        {tiers.filter((tier) => tier.minQty < scale).map((tier) => (
          <span key={tier.minQty} className="absolute inset-y-0 w-0.5 bg-white" style={{ left: percent(tier.minQty) }} />
        ))}
      </div>
      {prices ? (
        <ul className="mt-3 tabular-nums">
          {tiers.map((tier) => (
            <li key={tier.minQty} className="flex items-baseline justify-between gap-3 border-b border-brand-line py-2">
              <span className="text-on-brand-soft">{formatQuantity(tier.minQty, unit)}{tier.minQty === minimum && ', minimum'}</span>
              <strong className="text-xl">{formatMoney(tier.unitPrice)}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-base text-on-brand-soft">Marks: {tiers.map((tier) => formatNumber(tier.minQty)).join(', ')} {pluralUnit(unit)}</p>
      )}
    </div>
  )
}

function Legend({ swatch, children }: { swatch: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className={cn('size-3.5 rounded-[3px] border', swatch)} />
      <span>{children}</span>
    </span>
  )
}
