import { formatNumber, formatQuantity } from '../lib/format'
import type { ApiOrder } from '../types/catalog'
import { Pallet } from './Pallet'
import type { PalletBase } from './Pallet'

// More boxes than this are too small to see, so one box stands for several units.
const maxBoxes = 200
const maxLayers = 4
const bases: PalletBase[] = [
  { columns: 2, rows: 2 },
  { columns: 3, rows: 2 },
  { columns: 4, rows: 3 },
  { columns: 5, rows: 4 },
]

type OrderPalletProps = {
  order: ApiOrder
  onBrand?: boolean
  className?: string
}

/** What is in an order so far, with an outline up to its highest price tier. */
export function OrderPallet({ order, onBrand = false, className }: OrderPalletProps) {
  const { unit, priceTiers } = order.product
  const collected = order.collectedQty
  const mine = order.yourQuantity ?? 0
  const marks = [...new Set([order.moq, ...priceTiers.map((tier) => tier.minQty)])].filter((mark) => mark >= order.moq)

  const top = Math.max(...marks, collected)
  const perBox = Math.ceil(top / maxBoxes)
  const boxes = top / perBox
  const base = bases.find(({ columns, rows }) => boxes / (columns * rows) <= maxLayers) ?? bases[bases.length - 1]
  const perLayer = base.columns * base.rows * perBox

  const total = collected > 0 ? Math.max(1, Math.floor(collected / perBox)) : 0
  const yours = mine > 0 ? Math.min(total, Math.max(1, Math.round(mine / perBox))) : 0

  const levels = marks.map((mark) => mark / perLayer)
  const height = Math.ceil(total / (base.columns * base.rows))
  // A last, half-empty layer can stand above the highest tier.
  if (height > Math.max(...levels)) levels.push(height)

  return (
    <figure>
      <Pallet
        groups={[{ count: total - yours, owner: 'others' }, { count: yours, owner: 'mine' }]}
        base={base}
        levels={levels}
        outline={onBrand ? '#82bfae' : '#7d8781'}
        gap={onBrand ? 'var(--color-accent-700)' : '#fff'}
        className={className}
        label={`A pallet with ${formatNumber(collected)} of the ${formatQuantity(order.moq, unit)} needed for the minimum${mine > 0 ? `, ${formatNumber(mine)} of them yours` : ''}.`}
      />
      {perBox > 1 && (
        <figcaption className={onBrand ? 'mt-1 text-center text-base text-on-brand-soft' : 'mt-1 text-center text-sm text-muted'}>
          1 box = {formatQuantity(perBox, unit)}
        </figcaption>
      )}
    </figure>
  )
}
