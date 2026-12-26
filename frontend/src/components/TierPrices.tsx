import { cn, formatMoney, formatQuantity } from '../lib/format'
import type { ApiPriceTier } from '../types/catalog'

function byQuantity(tiers: ApiPriceTier[]) {
  return [...tiers].sort((a, b) => a.minQty - b.minQty)
}

/** Percent below retail, or null when the price saves nothing. */
export function savingPercent(price: number, retail: number): number | null {
  if (retail <= 0 || price >= retail) return null
  return Math.round((1 - price / retail) * 100)
}

/**
 * What this quantity costs at each pool size. The pool total decides the
 * price, not the buyer's own quantity.
 */
export function TierPrices({ tiers, quantity, unit, retailPrice }: { tiers: ApiPriceTier[]; quantity: number | null; unit: string; retailPrice: number }) {
  const sorted = byQuantity(tiers)
  const head = 'border-b border-line pb-2 pl-2 align-bottom text-[15px] leading-tight font-semibold text-muted'
  return (
    <table className="w-full border-separate border-spacing-0 text-base tabular-nums sm:text-[17px]">
      <thead>
        <tr>
          <th scope="col" className={cn(head, 'text-left sm:pl-3')}>When the pool has</th>
          <th scope="col" className={cn(head, 'text-right')}>Per {unit}</th>
          <th scope="col" className={cn(head, 'text-right')}>You save</th>
          <th scope="col" className={cn(head, 'pr-2 text-right sm:pr-3')}>You pay</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((tier, index) => {
          const best = index === sorted.length - 1 && sorted.length > 1
          const saving = savingPercent(tier.unitPrice, retailPrice)
          const cell = cn('py-3 pl-2', best ? 'bg-brand-tint font-bold text-accent-700' : 'border-b border-ink-100')
          return (
            <tr key={tier.minQty}>
              <th scope="row" className={cn(cell, 'text-left sm:pl-3', !best && 'font-semibold')}>{formatQuantity(tier.minQty, unit)}</th>
              <td className={cn(cell, 'text-right')}>{formatMoney(tier.unitPrice)}</td>
              <td className={cn(cell, 'text-right')}>{saving === null ? '—' : `${saving}%`}</td>
              <td className={cn(cell, 'pr-2 text-right font-bold sm:pr-3')}>{quantity === null ? '—' : formatMoney(tier.unitPrice * quantity)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** The same costs as short rows, on the dark panel or on a white card. */
export function TierCosts({ tiers, quantity, unit, current, onBrand = false }: { tiers: ApiPriceTier[]; quantity: number | null; unit: string; current?: number; onBrand?: boolean }) {
  return (
    <ul className="tabular-nums">
      {byQuantity(tiers).map((tier) => (
        <li key={tier.minQty} className={cn('flex items-baseline justify-between gap-3 py-2.5', onBrand ? 'border-b border-brand-line' : 'border-t border-ink-100')}>
          <span className={cn(current === tier.minQty && 'font-bold text-accent-700')}>
            {onBrand ? formatQuantity(tier.minQty, unit) : `Pool of ${formatQuantity(tier.minQty, unit)}`}
            {current === tier.minQty && ', price now'}
          </span>
          <span className={cn('ml-auto', onBrand ? 'text-on-brand-soft' : 'text-muted')}>{formatMoney(tier.unitPrice)} each</span>
          <strong className="min-w-20 text-right text-lg">{quantity === null ? '—' : formatMoney(tier.unitPrice * quantity)}</strong>
        </li>
      ))}
    </ul>
  )
}
