import { useState } from 'react'
import { Button } from './Button'
import { QuantityStepper } from './QuantityStepper'
import { TierCosts } from './TierPrices'
import { api, exampleMode } from '../lib/api'
import { isApiError } from '../lib/app-state'
import { formatBusinesses, formatQuantity, pluralUnit, wholeNumber } from '../lib/format'
import type { ApiOrder } from '../types/catalog'
import { phoneLink } from '../lib/contact'

/**
 * The buyer's quantity and what it costs. A change is saved with a button, not
 * on each click: reaching the minimum confirms the order for everyone in it.
 */
export function QuantityEditor({ order, currentTier, onChange }: { order: ApiOrder; currentTier?: number; onChange: (order: ApiOrder, message: string) => void }) {
  const current = order.yourQuantity ?? 0
  const [text, setText] = useState(String(current))
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const unit = order.product.unit
  const next = wholeNumber(text)
  const changed = text.trim() !== String(current)
  const pool = order.collectedQty - current + (next ?? current)

  async function save() {
    if (next === null) {
      setError('Enter a quantity of at least 1')
      return
    }
    setPending(true)
    setError('')
    try {
      const updated = await api.changeQuantity(order.id, next)
      onChange(
        updated,
        order.status === 'open' && updated.status === 'confirmed'
          ? `Your quantity is now ${formatQuantity(next, unit)}. The minimum is reached, so the order is confirmed.`
          : `Your quantity is now ${formatQuantity(next, unit)}.`,
      )
    } catch (reason) {
      setError(isApiError(reason) ? (reason.fieldErrors?.quantity ?? reason.message) : 'Could not change the quantity')
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (changed) void save()
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <h2 className="font-serif text-2xl font-semibold">Your {pluralUnit(unit)}</h2>
        {exampleMode ? (
          <strong className="text-xl">{formatQuantity(current, unit)}</strong>
        ) : (
          <QuantityStepper id="change-qty" label="Change your quantity" unit={unit} value={text} error={error} disabled={pending} onChange={(value) => { setText(value); setError('') }} />
        )}
      </div>
      <div className="mt-4">
        <TierCosts tiers={order.product.priceTiers} quantity={next} unit={unit} current={currentTier} />
      </div>
      {changed && (
        <div className="mt-4 rounded-[10px] bg-brand-tint p-4">
          {next !== null && order.status === 'open' && pool >= order.moq && (
            <p className="mb-3 text-ink-soft">This reaches the minimum. The order is confirmed and closes to new businesses.</p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" size="lg" disabled={pending}>{pending ? 'Saving…' : 'Save quantity'}</Button>
            <Button size="lg" variant="ghost" disabled={pending} onClick={() => { setText(String(current)); setError('') }}>Cancel</Button>
          </div>
        </div>
      )}
      <p className="mt-3 text-muted">
        {order.status === 'confirmed'
          ? 'You can change this until someone pays, as long as the pool stays at its minimum. Delivery is added at checkout.'
          : 'You can change this while the order is open. Delivery is added at checkout.'}
      </p>
    </form>
  )
}

/** Who is in the order. Names and contacts are only sent to participants. */
export function OrderBusinesses({ order, businessName }: { order: ApiOrder; businessName: string }) {
  const others = order.coBuyers ?? []
  const unit = order.product.unit
  if (!order.yourQuantity) {
    return (
      <section>
        <h2 className="font-serif text-2xl font-semibold">Businesses in this order</h2>
        <p className="mt-3 flex justify-between gap-3 border-y border-line py-3.5">
          <strong>{formatBusinesses(order.participantCount)}</strong>
          <span className="tabular-nums">{formatQuantity(order.collectedQty, unit)}</span>
        </p>
        <p className="mt-3 text-muted">Names and contacts are shown only to businesses in the order. Delivery addresses stay private.</p>
      </section>
    )
  }
  return (
    <section>
      <h2 className="font-serif text-2xl font-semibold">Businesses in this order</h2>
      <ul className="mt-3 border-t border-line">
        <li className="flex justify-between gap-3 border-b border-line py-3.5">
          <span className="min-w-0 break-words"><strong>{businessName || 'Your business'}</strong> (you)</span>
          <span className="shrink-0 tabular-nums">{formatQuantity(order.yourQuantity, unit)}</span>
        </li>
        {others.map((buyer) => (
          <li key={buyer.email} className="flex justify-between gap-3 border-b border-line py-3.5">
            <span className="min-w-0 break-words">
              <strong>{buyer.businessName || 'A business'}</strong>
              {buyer.contactName && <span className="block text-muted">{buyer.contactName}</span>}
              {buyer.description && <span className="mt-1 block whitespace-pre-line text-ink-soft">{buyer.description}</span>}
              {buyer.email && <a href={`mailto:${buyer.email}`} className="block break-all font-semibold text-accent-700">{buyer.email}</a>}
              {buyer.phone && <a href={phoneLink(buyer.phone)} className="block font-semibold text-accent-700">{buyer.phone}</a>}
            </span>
            <span className="shrink-0 tabular-nums">{formatQuantity(buyer.quantity, unit)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-muted">
        {order.participantCount === 1 && (order.status === 'open' ? "You're the only business so far. " : "You're the only business in this order. ")}
        Everyone who joins sees each other's name, contacts and business description. Delivery addresses stay private.
      </p>
    </section>
  )
}
