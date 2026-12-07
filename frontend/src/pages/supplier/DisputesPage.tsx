import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { DisputeReply, DisputeStatusBadge, DisputeThread, PhotoPicker } from '../../components/Disputes'
import { api } from '../../lib/api'
import { fieldErrorsOf, isApiError } from '../../lib/app-state'
import { formatDeliveryStatus, formatMoney, formatQuantity, formatReceiptStatus } from '../../lib/format'
import type { DisputeDetail } from '../../types/catalog'
import { SupplierFrame } from './ShopPage'

export function SupplierDisputesPage() {
  return (
    <SupplierFrame
      title="Disputes"
      lede="Buyers who report a problem with your goods. Respond once with your side and any photos. An admin then decides, and can refund the buyer."
    >
      <DisputeDesk />
    </SupplierFrame>
  )
}

function DisputeDesk() {
  const [disputes, setDisputes] = useState<DisputeDetail[] | null>(null)
  const [message, setMessage] = useState('')
  const [showClosed, setShowClosed] = useState(false)

  useEffect(() => {
    api.supplierDisputes()
      .then(setDisputes)
      .catch((error) => setMessage(isApiError(error) ? error.message : 'Disputes could not be loaded'))
  }, [])

  if (message) return <p role="alert" className="text-danger">{message}</p>
  if (!disputes) return <p className="text-ink-700">Loading disputes…</p>

  const open = disputes.filter((item) => item.status === 'open')
  const closed = disputes.filter((item) => item.status !== 'open')
  const lost = closed.filter((item) => item.decision === 'buyer').length

  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-3 gap-3 sm:max-w-lg">
        <Stat label="Open" value={open.length} />
        <Stat label="Waiting on you" value={open.filter((item) => !item.supplierResponse).length} />
        <Stat label="Lost" value={lost} />
      </dl>
      {open.length === 0 && <p className="text-ink-700">No open disputes. Good work.</p>}
      <ul className="grid gap-4">
        {open.map((item) => (
          <li key={item.id}>
            <SupplierDisputeCard
              dispute={item}
              onChange={(updated) => setDisputes((current) => (current ?? []).map((row) => (row.id === updated.id ? updated : row)))}
            />
          </li>
        ))}
      </ul>
      {closed.length > 0 && (
        <div>
          <button type="button" className="text-sm font-semibold text-accent-800" onClick={() => setShowClosed((value) => !value)}>
            {showClosed ? 'Hide' : 'Show'} closed disputes ({closed.length})
          </button>
          {showClosed && (
            <ul className="mt-4 grid gap-4">
              {closed.map((item) => (
                <li key={item.id}><SupplierDisputeCard dispute={item} onChange={() => undefined} /></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function SupplierDisputeCard({ dispute, onChange }: { dispute: DisputeDetail; onChange: (dispute: DisputeDetail) => void }) {
  const [response, setResponse] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const canRespond = dispute.status === 'open' && !dispute.supplierResponse

  async function handleRespond() {
    setPending(true)
    setErrors({})
    setMessage('')
    try {
      onChange(await api.respondToDispute(dispute.id, { response, photos }))
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setMessage(isApiError(error) ? error.message : 'Could not send the response')
    } finally {
      setPending(false)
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
        {dispute.businessName} · {formatQuantity(dispute.quantity, dispute.productUnit)} · paid {formatMoney(dispute.paidAmount)}
        {' · '}Delivery: {formatDeliveryStatus(dispute.deliveryStatus || null)} · Buyer: {formatReceiptStatus(dispute.receiptStatus || null)}
      </p>
      <DisputeThread dispute={dispute} buyerLabel={dispute.businessName || 'Buyer'} />
      {canRespond && (
        <form
          className="mt-4 grid gap-3 border-t border-ink-200 pt-4"
          onSubmit={(event) => {
            event.preventDefault()
            void handleRespond()
          }}
        >
          <label className="block text-sm font-semibold text-ink-900" htmlFor={`response-${dispute.id}`}>
            Your response
            <textarea
              id={`response-${dispute.id}`}
              value={response}
              rows={3}
              placeholder="What happened, and what you offer: a replacement, a partial refund, or why you disagree."
              className={`mt-1.5 block w-full rounded-md border bg-white px-3 py-2 text-base font-normal text-ink-900 ${errors.response ? 'border-danger' : 'border-ink-300'}`}
              onChange={(event) => setResponse(event.target.value)}
            />
            {errors.response && <span className="mt-1 block text-sm font-normal text-danger">{errors.response}</span>}
          </label>
          <PhotoPicker id={`response-photos-${dispute.id}`} photos={photos} onChange={setPhotos} upload={api.supplierUpload} />
          {message && <p role="alert" className="text-sm text-danger">{message}</p>}
          <p className="text-xs text-ink-600">You can respond once. The buyer and admins are notified.</p>
          <Button type="submit" className="w-fit" disabled={pending}>{pending ? 'Sending…' : 'Send response'}</Button>
        </form>
      )}
      {dispute.status === 'open' && !canRespond && (
        <DisputeReply
          disputeId={dispute.id}
          upload={api.supplierUpload}
          placeholder="Answer the buyer or the admin."
          onPosted={(messages) => onChange({ ...dispute, messages })}
        />
      )}
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-ink-200 bg-white p-3">
      <dt className="text-xs font-semibold text-ink-600">{label}</dt>
      <dd className="mt-1 font-serif text-2xl text-ink-950">{value}</dd>
    </div>
  )
}
