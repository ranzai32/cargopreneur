import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { DisputeReply, DisputeStatusBadge, DisputeThread } from '../../components/Disputes'
import { api } from '../../lib/api'
import { fieldErrorsOf, isApiError, useAppState } from '../../lib/app-state'
import { cn, formatDeliveryStatus, formatMoney, formatQuantity, formatReceiptStatus } from '../../lib/format'
import type { AdminDispute, DisputeDecision } from '../../types/catalog'
import { AdminFrame } from './AdminFrame'

type Filter = 'open' | 'resolved' | 'withdrawn' | 'all'

const filters: Array<{ value: Filter; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'withdrawn', label: 'Withdrawn' },
  { value: 'all', label: 'All' },
]

export function AdminDisputesPage() {
  return (
    <AdminFrame
      title="Disputes"
      lede="Read the buyer's complaint and the supplier's response, then decide. A decision for the buyer can refund all or part of what they paid."
    >
      <DisputeManager />
    </AdminFrame>
  )
}

function DisputeManager() {
  const { loadAdminDisputes } = useAppState()
  const [disputes, setDisputes] = useState<AdminDispute[]>([])
  const [loaded, setLoaded] = useState(false)
  const [message, setMessage] = useState('')
  const [blocked, setBlocked] = useState('')
  const [filter, setFilter] = useState<Filter>('open')

  useEffect(() => {
    let cancel = false
    loadAdminDisputes()
      .then((items) => {
        if (!cancel) {
          setDisputes(items)
          setLoaded(true)
        }
      })
      .catch((error) => {
        if (cancel) return
        if (isApiError(error) && (error.status === 401 || error.status === 403)) {
          setBlocked(error.status === 403 ? 'You do not have access to this' : error.message)
          return
        }
        setMessage(isApiError(error) ? error.message : 'Disputes could not be loaded')
        setLoaded(true)
      })
    return () => {
      cancel = true
    }
  }, [loadAdminDisputes])

  if (blocked) {
    return <p role="alert" className="text-danger">{blocked}</p>
  }

  const counts = {
    open: disputes.filter((item) => item.status === 'open').length,
    resolved: disputes.filter((item) => item.status === 'resolved').length,
    withdrawn: disputes.filter((item) => item.status === 'withdrawn').length,
    all: disputes.length,
  }
  const visible = filter === 'all' ? disputes : disputes.filter((item) => item.status === filter)
  const refunded = disputes.reduce((sum, item) => sum + (item.status === 'resolved' ? item.refundAmount : 0), 0)

  return (
    <div>
      {message && <p role="alert" className="mb-4 text-danger">{message}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Dispute status" className="flex flex-wrap gap-2">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={filter === item.value}
              onClick={() => setFilter(item.value)}
              className={cn(
                'rounded-full px-3 py-1.5 text-sm font-semibold',
                filter === item.value ? 'bg-accent-700 text-white' : 'border border-ink-300 bg-white text-ink-800',
              )}
            >
              {item.label} ({counts[item.value]})
            </button>
          ))}
        </div>
        {refunded > 0 && <p className="text-sm text-ink-700">Refunded through disputes: <span className="font-semibold">{formatMoney(refunded)}</span></p>}
      </div>
      {!loaded && <p className="mt-6 text-ink-700">Loading disputes…</p>}
      {loaded && visible.length === 0 && (
        <p className="mt-6 text-ink-700">{filter === 'open' ? 'No open disputes.' : 'No disputes in this list.'}</p>
      )}
      <ul className="mt-6 grid gap-4">
        {visible.map((dispute) => (
          <li key={dispute.id}>
            <AdminDisputeCard
              dispute={dispute}
              onResolved={(updated) => setDisputes((current) => current.map((item) => (item.id === updated.id ? updated : item)))}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

function AdminDisputeCard({ dispute, onResolved }: { dispute: AdminDispute; onResolved: (dispute: AdminDispute) => void }) {
  const { resolveDispute } = useAppState()
  const paid = dispute.paymentStatus === 'paid'
  const [note, setNote] = useState('')
  const [refund, setRefund] = useState(dispute.refundable > 0 ? dispute.refundable.toFixed(2) : '0')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<DisputeDecision | ''>('')

  async function handleResolve(decision: DisputeDecision) {
    const amount = Number(refund)
    if (decision === 'buyer' && paid && (!Number.isFinite(amount) || amount < 0)) {
      setErrors({ refundAmount: 'Enter a refund of 0 or more' })
      return
    }
    const summary = decision === 'buyer'
      ? `Resolve for the buyer${paid && amount > 0 ? ` and refund ${formatMoney(amount)}` : ''}?`
      : 'Resolve for the supplier, with no refund?'
    if (!window.confirm(summary)) return
    setPending(decision)
    setErrors({})
    setMessage('')
    try {
      const resolved = await resolveDispute(dispute.id, {
        decision,
        outcome: note,
        refundAmount: decision === 'buyer' && paid ? amount : null,
      })
      onResolved(resolved)
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setMessage(isApiError(error) ? error.message : 'Could not resolve the dispute')
    } finally {
      setPending('')
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DisputeStatusBadge dispute={dispute} />
        <Link to={`/orders/${dispute.orderId}`} className="text-sm font-semibold text-accent-800">Open the order</Link>
      </div>
      <h2 className="mt-3 font-serif text-2xl text-ink-950">{dispute.productName}</h2>
      <p className="mt-1 text-sm text-ink-700">
        {dispute.businessName} against {dispute.supplierName} · order {dispute.orderStatus}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-md bg-ink-50 p-3 text-sm sm:grid-cols-4">
        <Fact label="Quantity" value={formatQuantity(dispute.quantity, dispute.productUnit)} />
        <Fact label="Paid" value={paid ? formatMoney(dispute.paidAmount) : 'Not paid'} />
        <Fact label="Already refunded" value={formatMoney(dispute.refundedAmount)} />
        <Fact label="Delivery" value={`${formatDeliveryStatus(dispute.deliveryStatus || null)} · ${formatReceiptStatus(dispute.receiptStatus || null)}`} />
      </dl>
      <DisputeThread dispute={dispute} buyerLabel={dispute.businessName || 'Buyer'} />
      {dispute.status === 'open' && (
        <DisputeReply
          disputeId={dispute.id}
          upload={api.uploadEvidence}
          placeholder="Ask either side for more details. Both see it."
          onPosted={(messages) => onResolved({ ...dispute, messages })}
        />
      )}
      {dispute.status === 'open' && (
        <div className="mt-5 grid gap-3 border-t border-ink-200 pt-4">
          {!dispute.supplierResponse && (
            <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">The supplier has not responded yet. You can still decide.</p>
          )}
          <label className="block text-sm font-semibold text-ink-900" htmlFor={`note-${dispute.id}`}>
            Note to both sides (optional)
            <textarea
              id={`note-${dispute.id}`}
              value={note}
              rows={2}
              className="mt-1.5 block w-full rounded-md border border-ink-300 bg-white px-3 py-2 text-base font-normal text-ink-900"
              onChange={(event) => setNote(event.target.value)}
            />
            {errors.outcome && <span className="mt-1 block text-sm font-normal text-danger">{errors.outcome}</span>}
          </label>
          {paid ? (
            <label className="block text-sm font-semibold text-ink-900" htmlFor={`refund-${dispute.id}`}>
              Refund if decided for the buyer
              <span className="mt-1.5 flex items-center gap-2">
                <input
                  id={`refund-${dispute.id}`}
                  type="number"
                  min={0}
                  max={dispute.refundable}
                  step="0.01"
                  value={refund}
                  onChange={(event) => setRefund(event.target.value)}
                  className={cn('h-11 w-40 rounded-md border bg-white px-3 font-normal', errors.refundAmount ? 'border-danger' : 'border-ink-300')}
                />
                <button type="button" className="text-sm font-semibold text-accent-800" onClick={() => setRefund(dispute.refundable.toFixed(2))}>
                  Full ({formatMoney(dispute.refundable)})
                </button>
              </span>
              {errors.refundAmount && <span className="mt-1 block text-sm font-normal text-danger">{errors.refundAmount}</span>}
              <span className="mt-1 block text-xs font-normal text-ink-600">Payments are simulated: this records the refund on the buyer's order.</span>
            </label>
          ) : (
            <p className="text-sm text-ink-700">This buyer has not paid, so a decision has no refund.</p>
          )}
          {message && <p role="alert" className="text-sm text-danger">{message}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={pending !== ''} onClick={() => void handleResolve('buyer')}>
              {pending === 'buyer' ? 'Saving…' : 'Resolve for the buyer'}
            </Button>
            <Button size="sm" variant="secondary" disabled={pending !== ''} onClick={() => void handleResolve('supplier')}>
              {pending === 'supplier' ? 'Saving…' : 'Resolve for the supplier'}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-ink-600">{label}</dt>
      <dd className="mt-0.5 text-ink-900">{value}</dd>
    </div>
  )
}
