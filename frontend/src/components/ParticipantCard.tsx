import type { ReactNode } from 'react'
import { deliveryChoice } from '../lib/delivery'
import { cn, formatMoney, formatQuantity } from '../lib/format'
import type { ApiParticipation } from '../types/catalog'
import { phoneLink } from '../lib/contact'

type Step = { label: string; done: boolean; note?: string }

function stepsFor(participant: ApiParticipation): Step[] {
  const paid = participant.paymentStatus === 'paid'
  const shipped = participant.deliveryStatus === 'shipped' || participant.deliveryStatus === 'delivered'
  const delivered = participant.deliveryStatus === 'delivered'
  const received = participant.receiptStatus === 'received'
  return [
    { label: 'Paid', done: paid },
    { label: 'Shipped', done: shipped },
    { label: 'Delivered', done: delivered },
    { label: 'Received', done: received, note: received && participant.autoReceived ? 'automatic' : undefined },
  ]
}

/** One buyer in a pooled order, as the supplier or an admin sees it. */
export function ParticipantCard({
  participant,
  unit,
  index,
  actions,
}: {
  participant: ApiParticipation
  unit: string
  index: number
  actions?: ReactNode
}) {
  const steps = stepsFor(participant)
  const current = steps.findIndex((step) => !step.done)
  const delivery = participant.deliveryMethod ? deliveryChoice(participant.deliveryMethod, participant.quantity) : null
  const refunded = participant.refundedAmount ?? 0

  return (
    <div className="rounded-lg border border-ink-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">Buyer {index + 1}</p>
          <p className="mt-0.5 font-semibold text-ink-950">{participant.buyerName || 'A business'}</p>
          {(participant.buyerContact || participant.buyerEmail) && (
            <p className="mt-0.5 text-sm text-ink-700">
              {participant.buyerContact}
              {participant.buyerContact && participant.buyerEmail ? ' · ' : ''}
              {participant.buyerEmail && (
                <a href={`mailto:${participant.buyerEmail}`} className="font-semibold text-accent-800">{participant.buyerEmail}</a>
              )}
            </p>
          )}
          {participant.buyerPhone && (
            <a href={phoneLink(participant.buyerPhone)} className="mt-0.5 block text-sm font-semibold text-accent-800">{participant.buyerPhone}</a>
          )}
          {participant.buyerAbout && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-700">{participant.buyerAbout}</p>}
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-xs font-semibold',
            participant.paymentStatus === 'paid' ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning',
          )}
        >
          {participant.paymentStatus === 'paid' ? 'Paid' : 'Not paid yet'}
        </span>
      </div>

      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold text-ink-600">Quantity</dt>
          <dd className="mt-0.5 text-ink-900">{formatQuantity(participant.quantity, unit)}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-ink-600">Delivery</dt>
          <dd className="mt-0.5 text-ink-900">
            {delivery ? delivery.name : '—'}
            {participant.shippingFee > 0 && <span className="text-ink-600"> · {formatMoney(participant.shippingFee)}</span>}
          </dd>
        </div>
        <div className="sm:col-span-1">
          <dt className="text-xs font-semibold text-ink-600">Address</dt>
          <dd className="mt-0.5 break-words text-ink-900">{participant.shippingAddress || '—'}</dd>
        </div>
      </dl>

      <ol className="mt-4 grid grid-cols-4" aria-label="Delivery progress">
        {steps.map((step, i) => (
          <li key={step.label} className="relative flex flex-col items-center text-center">
            {i > 0 && (
              <span
                aria-hidden="true"
                className={cn('absolute right-1/2 top-3 h-0.5 w-full', step.done ? 'bg-accent-600' : 'bg-ink-200')}
              />
            )}
            <span
              className={cn(
                'relative z-10 flex size-6 items-center justify-center rounded-full border-2 text-xs font-bold',
                step.done
                  ? 'border-accent-600 bg-accent-600 text-white'
                  : i === current
                    ? 'border-accent-600 bg-white text-accent-700'
                    : 'border-ink-300 bg-white text-ink-400',
              )}
            >
              {step.done ? '✓' : i + 1}
            </span>
            <span className={cn('mt-1 text-xs font-semibold', step.done ? 'text-ink-900' : 'text-ink-500')}>
              {step.label}
            </span>
            {step.note && <span className="text-[11px] text-ink-500">{step.note}</span>}
            <span className="sr-only">{step.done ? 'done' : i === current ? 'next' : 'not yet'}</span>
          </li>
        ))}
      </ol>

      {refunded > 0 && (
        <p className="mt-3 rounded-md bg-success-soft px-3 py-1.5 text-sm text-success">Refunded through a dispute: {formatMoney(refunded)}</p>
      )}
      {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
