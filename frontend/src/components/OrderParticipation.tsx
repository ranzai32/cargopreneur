import { useState } from 'react'
import { Card } from './Card'
import { api, exampleMode } from '../lib/api'
import { isApiError } from '../lib/app-state'
import { formatQuantity } from '../lib/format'
import type { ApiOrder } from '../types/catalog'

/** Shows the buyer's quantity in an open order and lets them change it. */
export function QuantityEditor({ order, onChange }: { order: ApiOrder; onChange: (order: ApiOrder, message: string) => void }) {
  const current = order.yourQuantity ?? 0
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(String(current))
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const unit = order.product.unit

  async function save() {
    const trimmed = text.trim()
    if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1) {
      setError('Enter a quantity of at least 1')
      return
    }
    const next = Number(trimmed)
    if (next === current) {
      setEditing(false)
      return
    }
    setPending(true)
    setError('')
    try {
      const updated = await api.changeQuantity(order.id, next)
      setEditing(false)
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

  if (!editing) {
    return (
      <div className="mt-3">
        <p className="text-ink-700">You joined with {formatQuantity(current, unit)}.</p>
        {!exampleMode && (
          <button
            type="button"
            className="mt-2 text-sm font-semibold text-accent-800"
            onClick={() => {
              setText(String(current))
              setError('')
              setEditing(true)
            }}
          >
            Change quantity
          </button>
        )}
      </div>
    )
  }

  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <label className="block text-sm font-semibold text-ink-900" htmlFor="change-qty">New quantity ({unit})</label>
      <input
        id="change-qty"
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        autoFocus
        value={text}
        aria-invalid={Boolean(error)}
        onChange={(event) => {
          setText(event.target.value)
          setError('')
        }}
        className={`mt-1.5 h-11 w-full rounded-md border px-3 ${error ? 'border-danger' : 'border-ink-300'}`}
      />
      {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
      <p className="mt-2 text-xs text-ink-600">
        {order.status === 'confirmed'
          ? 'The order is confirmed, so the total must stay at the supplier minimum or above. Changes stop once anyone pays.'
          : 'You can change it while the order is open. Changes stop once anyone pays.'}
      </p>
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={pending} className="h-10 rounded-md bg-accent-700 px-4 text-sm font-semibold text-white hover:bg-accent-800 disabled:opacity-60">
          {pending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={() => setEditing(false)} className="h-10 rounded-md px-3 text-sm font-semibold text-ink-800 hover:bg-ink-100">
          Cancel
        </button>
      </div>
    </form>
  )
}

/** The other businesses in the same order, so buyers can coordinate. */
export function OtherBuyers({ order }: { order: ApiOrder }) {
  const others = order.coBuyers ?? []
  return (
    <Card className="mt-8 p-5 sm:p-6">
      <h2 className="font-serif text-2xl text-ink-950">Businesses in this order</h2>
      <p className="mt-2 text-sm text-ink-700">
        Everyone who joined sees each other's name and email, so you can coordinate. Delivery addresses stay private.
      </p>
      {others.length === 0 ? (
        <p className="mt-3 text-sm text-ink-600">You're the only business in this order so far.</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {others.map((buyer) => (
            <li key={buyer.email} className="rounded-md border border-ink-200 bg-white px-4 py-3">
              <p className="font-semibold text-ink-950">{buyer.businessName || 'A business'}</p>
              {buyer.contactName && <p className="text-sm text-ink-700">{buyer.contactName}</p>}
              {buyer.email && (
                <a href={`mailto:${buyer.email}`} className="mt-1 block break-all text-sm font-semibold text-accent-800">{buyer.email}</a>
              )}
              <p className="mt-1 text-xs text-ink-600">{formatQuantity(buyer.quantity, order.product.unit)} in this order</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
