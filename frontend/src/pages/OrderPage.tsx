import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Container } from '../components/Container'
import { DeliveryRoute } from '../components/DeliveryRoute'
import { InviteButton } from '../components/InviteButton'
import { OrderBusinesses, QuantityEditor } from '../components/OrderParticipation'
import { PageLayout } from '../components/PageLayout'
import { PoolGrid } from '../components/PoolGrid'
import { QuantityStepper } from '../components/QuantityStepper'
import { SupplierContact } from '../components/SupplierContact'
import { TierCosts, savingPercent } from '../components/TierPrices'
import { StatusBadge } from './OrdersPage'
import { fieldErrorsOf, isApiError, useAppState } from '../lib/app-state'
import { deliveryChoice } from '../lib/delivery'
import { resolveTier } from '../lib/pricing'
import { cn, daysUntil, disputeCategories, formatDay, formatDaysLeft, formatMoney, formatQuantity, pluralUnit, wholeNumber } from '../lib/format'
import { mediaUrl } from '../lib/media'
import { DisputeReply, DisputeStatusBadge, DisputeThread, PhotoPicker } from '../components/Disputes'
import { api } from '../lib/api'
import type { ApiOrder, DisputeCategory } from '../types/catalog'

export function OrderPage() {
  const { orderId = '' } = useParams()
  const navigate = useNavigate()
  const { user, loadOrder, joinOrder, receiveOrder } = useAppState()
  const [order, setOrder] = useState<ApiOrder | null>(null)
  // Kept as text so the field can be cleared while typing (e.g. to replace 1 with 25).
  const [quantityText, setQuantityText] = useState('1')
  const [quantityError, setQuantityError] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let cancel = false
    loadOrder(orderId)
      .then((item) => {
        if (cancel) return
        setError('')
        setOrder(item)
        document.title = `${item.product.name} order · CargoPrener`
      })
      .catch((reason) => {
        if (!cancel) setError(isApiError(reason) ? reason.message : 'Order not found')
      })
    return () => {
      cancel = true
    }
  }, [loadOrder, orderId])

  if (error || !order) {
    return (
      <PageLayout>
        <Container className="py-section">
          <p role={error ? 'alert' : 'status'} className={error ? 'text-danger' : 'text-ink-soft'}>{error || 'Loading the order…'}</p>
        </Container>
      </PageLayout>
    )
  }

  async function handleReceive() {
    setPending(true)
    setMessage('')
    try {
      const updated = await receiveOrder(orderId)
      setOrder(updated)
      setMessage(updated.status === 'completed' ? 'Both sides confirmed. This order is complete.' : 'You confirmed that the order was received.')
    } catch (reason) {
      setMessage(isApiError(reason) ? reason.message : 'Could not confirm receipt')
    } finally {
      setPending(false)
    }
  }

  async function handleJoin() {
    const quantity = wholeNumber(quantityText)
    if (quantity === null) {
      setQuantityError('Enter a quantity of at least 1')
      return
    }
    setQuantityError('')
    setPending(true)
    setMessage('')
    try {
      const updated = await joinOrder(orderId, quantity)
      setOrder(updated)
      setMessage(updated.status === 'confirmed' ? 'The minimum is reached. This order is confirmed.' : 'You joined this order.')
    } catch (reason) {
      const fields = fieldErrorsOf(reason)
      setMessage(fields.quantity || (isApiError(reason) ? reason.message : 'Could not join'))
    } finally {
      setPending(false)
    }
  }

  const { product } = order
  const unit = product.unit
  const mine = order.yourQuantity ?? 0
  const open = order.status === 'open' && daysUntil(order.deadline.slice(0, 10)) > 0
  const joined = mine > 0
  const paid = order.yourPaymentStatus === 'paid'
  const canPay = joined && order.status === 'confirmed' && !paid
  const delivered = order.yourDeliveryStatus === 'delivered'
  const received = order.yourReceiptStatus === 'received'
  // The supplier has to mark your own shipment delivered first; the API enforces the same.
  const canDispute = joined && delivered && (order.status === 'paid' || order.status === 'completed')
  const awaitingDelivery = paid && !delivered && order.status !== 'cancelled'
  const currentTier = resolveTier(order.collectedQty, product.priceTiers.map((tier) => ({ minQty: tier.minQty, price: tier.unitPrice })))
  const summary = poolSummary(order, { open, joined, paid, delivered, received, price: currentTier?.price ?? null })
  const steps = orderSteps(order, { open, joined, paid, delivered, received })
  const deadlineDay = formatDay(order.deadline)

  return (
    <PageLayout>
      <Container className="pt-5 pb-18 text-ink">
        <Link to={joined ? '/my-orders' : '/orders'} className="inline-block py-2.5 text-base font-semibold text-accent-700">{joined ? 'My orders' : 'Open orders'}</Link>

        <div className="mt-2 flex flex-wrap items-center gap-5">
          {product.imageUrl && <img src={mediaUrl(product.imageUrl)} alt="" className="h-23 w-29 rounded-xl object-cover" />}
          <div className="min-w-0 flex-[1_1_16rem]">
            <h1 className="font-serif text-3xl leading-[1.15] font-semibold tracking-tight break-words sm:text-[38px]">
              <Link to={`/catalog/${product.id}`} className="hover:underline">{product.name}</Link>
            </h1>
            <p className="text-ink-soft">
              <Link to={`/suppliers/${product.supplier.id}`} className="font-bold hover:underline">{product.supplier.name}</Link>, {product.supplier.region}
            </p>
          </div>
          <div className="sm:text-right">
            {open ? (
              <>
                <p className="text-[22px] leading-tight font-bold">{formatDaysLeft(daysUntil(order.deadline.slice(0, 10)))}</p>
                <p className="text-muted">Closes {deadlineDay}</p>
              </>
            ) : (
              <>
                <StatusBadge status={order.status} />
                <p className="mt-1 text-muted">Deadline {deadlineDay}</p>
              </>
            )}
          </div>
        </div>

        <section className="on-brand mt-7 grid items-center gap-8 rounded-[20px] bg-accent-700 p-5 text-white sm:p-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-14">
          <div>
            <h2 className="font-serif text-3xl leading-[1.12] font-semibold tracking-tight text-balance sm:text-[40px]">{summary.headline}</h2>
            <p className="mt-3 text-lg text-on-brand-soft">{summary.detail}</p>
            <div className="mt-6">
              {canPay ? (
                <Button size="xl" variant="onBrand" to={`/orders/${order.id}/checkout`}>Continue to checkout</Button>
              ) : open ? (
                <InviteButton path={`/orders/${order.id}`} />
              ) : !joined ? (
                <Button size="xl" variant="onBrand" to={`/orders/new?product=${product.id}`}>Start a new order</Button>
              ) : null}
            </div>
          </div>
          <PoolGrid mine={mine} others={Math.max(0, order.collectedQty - mine)} minimum={order.moq} tiers={product.priceTiers} unit={unit} prices />
        </section>

        <ol aria-label="Order progress" className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
          {steps.map((step) => (
            <li key={step.name} aria-current={step.current ? 'step' : undefined} className={cn('border-t-4 pt-3', step.on ? 'border-accent-700' : 'border-ink-200')}>
              <p className={cn('text-lg font-bold', step.on && 'text-accent-700')}>{step.name}</p>
              <p className="text-muted">{step.note}</p>
            </li>
          ))}
        </ol>

        {message && <p role="status" className="mt-6 rounded-[10px] bg-brand-tint px-4 py-3 text-accent-800">{message}</p>}

        <div className="mt-11 grid items-start gap-8 lg:grid-cols-2 lg:gap-14">
          {paid ? (
            <Panel title="Your delivery">
              <DeliveryRoute order={order} />
              <dl className="mt-6">
                <Row label="Quantity">{formatQuantity(mine, unit)}</Row>
                {order.yourDeliveryMethod && <Row label="Method">{deliveryChoice(order.yourDeliveryMethod, mine)?.name ?? order.yourDeliveryMethod}</Row>}
                {order.yourShippingFee !== null && <Row label="Delivery fee">{order.yourShippingFee === 0 ? 'Free' : formatMoney(order.yourShippingFee)}</Row>}
                {(order.yourRefundedAmount ?? 0) > 0 && <Row label="Refunded to you">{formatMoney(order.yourRefundedAmount ?? 0)}</Row>}
              </dl>
              {!delivered && <p className="mt-3 text-muted">You can confirm receipt after the supplier marks the order delivered.</p>}
              {delivered && !received && (
                <>
                  <p className="mt-3 text-ink-soft">Confirm receipt when the goods are with you. Something wrong? Open a dispute below instead. If you do neither within 7 days of delivery, receipt is confirmed for you.</p>
                  <Button size="xl" className="mt-4 w-full" disabled={pending} onClick={() => void handleReceive()}>
                    {pending ? 'Confirming…' : 'Order received'}
                  </Button>
                </>
              )}
              {received && (
                <p className="mt-3 text-ink-soft">
                  {order.yourAutoReceived ? 'Receipt was confirmed automatically 7 days after delivery.' : 'You confirmed receipt.'}
                  {order.status !== 'completed' && ' The order is complete when every participant has done the same and no dispute is open.'}
                </p>
              )}
            </Panel>
          ) : joined && (open || canPay) ? (
            <Panel>
              <QuantityEditor key={mine} order={order} currentTier={currentTier?.minQty} onChange={(updated, note) => { setOrder(updated); setMessage(note) }} />
            </Panel>
          ) : open ? (
            <Panel>
              <div className="flex flex-wrap items-center justify-between gap-3.5">
                <h2 className="font-serif text-2xl font-semibold">Add your {pluralUnit(unit)}</h2>
                <QuantityStepper id="join-qty" label="Your quantity" unit={unit} value={quantityText} error={quantityError} onChange={(value) => { setQuantityText(value); setQuantityError('') }} />
              </div>
              <div className="mt-4">
                <TierCosts tiers={product.priceTiers} quantity={wholeNumber(quantityText)} unit={unit} />
              </div>
              <p className="mt-3 text-muted">Nothing is charged until the pool reaches its minimum and you check out. Delivery is added at checkout.</p>
              {user ? (
                <Button size="xl" className="mt-5 w-full" disabled={pending} onClick={() => void handleJoin()}>{pending ? 'Joining…' : 'Join this order'}</Button>
              ) : (
                <Button size="xl" className="mt-5 w-full" onClick={() => navigate('/login', { state: { from: `/orders/${order.id}` } })}>Log in to join</Button>
              )}
            </Panel>
          ) : (
            <AboutProduct order={order} price={currentTier?.price ?? null} />
          )}

          <div className="grid min-w-0 gap-8">
            <OrderBusinesses order={order} businessName={user?.businessName ?? ''} />
            {joined ? (
              <SupplierContact supplierId={product.supplier.id} supplierName={product.supplier.name} />
            ) : open ? (
              <AboutProduct order={order} price={currentTier?.price ?? null} plain />
            ) : null}
          </div>
        </div>

        {(canDispute || awaitingDelivery || (order.disputes ?? []).length > 0) && (
          <BuyerDisputes order={order} canDispute={canDispute} onChange={setOrder} />
        )}
      </Container>
    </PageLayout>
  )
}

function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl bg-white p-5 sm:p-7">
      {title && <h2 className="font-serif text-2xl font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-t border-ink-100 py-2.5">
      <dt>{label}</dt>
      <dd className="text-right font-bold tabular-nums">{children}</dd>
    </div>
  )
}

/** What the pool is buying, for visitors who are not in the order. */
function AboutProduct({ order, price, plain = false }: { order: ApiOrder; price: number | null; plain?: boolean }) {
  const { product } = order
  const saving = price === null ? null : savingPercent(price, product.retailPrice)
  const body = (
    <>
      {product.description && <p className="mt-2 text-ink-soft">{product.description}</p>}
      <dl className="mt-4">
        <Row label="Category">{product.category}</Row>
        <Row label="Retail price">{formatMoney(product.retailPrice)} per {product.unit}</Row>
        {price !== null && <Row label="Price in this pool">{formatMoney(price)} per {product.unit}{saving !== null && `, ${saving}% less`}</Row>}
        {product.reviewCount > 0 && <Row label="Rating">{product.rating.toFixed(1)} from {product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'}</Row>}
      </dl>
      <Link to={`/catalog/${product.id}`} className="inline-block py-2.5 font-semibold text-accent-700">See the product</Link>
    </>
  )
  if (!plain) return <Panel title="About this product">{body}</Panel>
  return (
    <section>
      <h2 className="font-serif text-2xl font-semibold">About this product</h2>
      {body}
    </section>
  )
}

type OrderView = { open: boolean; joined: boolean; paid: boolean; delivered: boolean; received: boolean }

/** The headline on the dark panel. Joining closes as soon as the minimum is reached. */
function poolSummary(order: ApiOrder, view: OrderView & { price: number | null }): { headline: string; detail: string } {
  const unit = order.product.unit
  const collected = formatQuantity(order.collectedQty, unit)
  const each = view.price === null ? '' : ` at ${formatMoney(view.price)} each`
  const areIn = order.collectedQty === 1 ? 'is in' : 'are in'
  if (view.open) {
    return {
      headline: `${formatQuantity(Math.max(0, order.moq - order.collectedQty), unit)} to go before checkout opens`,
      detail: `${order.collectedQty} of ${formatQuantity(order.moq, unit)} ${areIn}. ${view.joined ? 'Invite a business that could use the rest.' : 'Add your quantity below, or share the link with another business.'}`,
    }
  }
  if (order.status === 'cancelled' || order.status === 'open') {
    return order.collectedQty >= order.moq
      ? { headline: 'This order was cancelled', detail: 'It will not be delivered.' }
      : { headline: 'This order is closed', detail: `It closed with ${order.collectedQty} of ${formatQuantity(order.moq, unit)}. Nobody has to buy.` }
  }
  if (order.status === 'completed') return { headline: 'This order is complete', detail: `${collected} were bought together${each}, and every delivery is finished.` }
  if (!view.joined) {
    return { headline: 'The minimum is reached', detail: `${collected} ${areIn}${each}. Joining is closed, but you can start a new order for the same product.` }
  }
  if (!view.paid) return { headline: 'The minimum is reached', detail: `${collected} ${areIn}${each}. Joining is closed and checkout is open.` }
  if (view.received) return { headline: 'You received your order', detail: 'The order is complete when every business has confirmed.' }
  if (view.delivered) return { headline: 'Your order was delivered', detail: 'Check the goods, then confirm that you received them.' }
  if (order.yourDeliveryStatus === 'shipped' && order.yourDeliveryMethod === 'pickup') {
    return { headline: 'Your order is ready for pickup', detail: 'Collect it from the supplier, who then marks it handed over.' }
  }
  if (order.yourDeliveryStatus === 'shipped') return { headline: 'Your order is on its way', detail: 'The supplier will mark it delivered when it arrives.' }
  return order.allPaid
    ? { headline: 'Everyone has paid', detail: `${collected}${each}. The supplier can ship now.` }
    : { headline: 'Your payment is recorded', detail: 'The supplier ships after every business in the order has paid.' }
}

function orderSteps(order: ApiOrder, view: OrderView) {
  const { open, joined, paid, delivered, received } = view
  const unit = order.product.unit
  const confirmed = joined && order.status !== 'open' && order.status !== 'cancelled'
  const reached = received ? 4 : paid ? 3 : confirmed ? 1 : joined || open ? 0 : -1
  const notes = [
    joined ? `Your ${pluralUnit(unit)} are in the pool` : open ? 'Add only what you need' : 'Joining is closed',
    paid ? 'Address and delivery chosen' : confirmed ? 'Ready for your address' : order.status === 'open' ? `Opens at ${formatQuantity(order.moq, unit)}` : 'For businesses in the order',
    paid ? 'Simulated payment recorded' : 'No card is charged',
    received ? 'You confirmed receipt' : delivered ? 'Confirm that you received it' : paid ? 'Waiting for the supplier' : 'You and the supplier both confirm',
  ]
  return ['Quantity', 'Checkout', 'Payment', 'Delivery'].map((name, index) => ({
    name,
    note: notes[index],
    on: index <= reached,
    current: index === reached,
  }))
}

function BuyerDisputes({ order, canDispute, onChange }: { order: ApiOrder; canDispute: boolean; onChange: (order: ApiOrder) => void }) {
  const { openDispute, withdrawDispute } = useAppState()
  const [category, setCategory] = useState<DisputeCategory>('damaged')
  const [reason, setReason] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const disputes = order.disputes ?? []
  const hasOpen = disputes.some((dispute) => dispute.status === 'open')

  async function handleOpen() {
    setPending(true)
    setErrors({})
    setMessage('')
    try {
      const updated = await openDispute(order.id, { category, reason, photos })
      onChange(updated)
      setReason('')
      setPhotos([])
      setMessage('Your dispute was opened. The supplier can respond, then an admin decides.')
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setMessage(isApiError(error) ? error.message : 'Could not open the dispute')
    } finally {
      setPending(false)
    }
  }

  async function handleWithdraw(id: string) {
    if (!window.confirm('Withdraw this dispute? Do this only if the problem was solved.')) return
    setPending(true)
    setMessage('')
    try {
      onChange(await withdrawDispute(id))
      setMessage('You withdrew the dispute.')
    } catch (error) {
      setMessage(isApiError(error) ? error.message : 'Could not withdraw the dispute')
    } finally {
      setPending(false)
    }
  }

  return (
    <Card className="mt-8 p-5 sm:p-6">
      <h2 className="font-serif text-2xl text-ink-950">Disputes</h2>
      <p className="mt-2 text-sm text-ink-700">
        If the goods arrive damaged, short or wrong, or are marked delivered but never came, open a dispute. The supplier is notified and can respond.
        An admin then decides and can refund you. Only you, the supplier, and admins see your dispute.
      </p>
      {message && <p role="status" className="mt-3 text-sm text-ink-800">{message}</p>}
      {disputes.length > 0 && (
        <ul className="mt-4 grid gap-3">
          {disputes.map((dispute) => (
            <li key={dispute.id} className="rounded-md border border-ink-200 p-4">
              <DisputeStatusBadge dispute={dispute} />
              <DisputeThread dispute={dispute} buyerLabel="You" />
              {dispute.status === 'open' && (
                <>
                  <DisputeReply
                    disputeId={dispute.id}
                    upload={api.uploadEvidence}
                    placeholder="Answer the supplier, or add what happened since."
                    onPosted={(messages) => onChange({
                      ...order,
                      disputes: disputes.map((item) => (item.id === dispute.id ? { ...item, messages } : item)),
                    })}
                  />
                  <div className="mt-3 border-t border-ink-200 pt-3">
                    <Button size="sm" variant="secondary" disabled={pending} onClick={() => void handleWithdraw(dispute.id)}>
                      Withdraw dispute
                    </Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {!canDispute && !hasOpen && order.status !== 'cancelled' && (
        <p className="mt-4 rounded-md bg-ink-50 px-3 py-2 text-sm text-ink-800">
          You can open a dispute after the supplier marks your order delivered. Until then, contact the supplier with any questions.
        </p>
      )}
      {canDispute && !hasOpen && (
        <form
          className="mt-5 grid gap-4 border-t border-ink-200 pt-5"
          onSubmit={(event) => {
            event.preventDefault()
            void handleOpen()
          }}
        >
          <h3 className="font-semibold text-ink-950">Open a dispute</h3>
          <label className="block text-sm font-semibold text-ink-900">
            What went wrong
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as DisputeCategory)}
              className="mt-1.5 block h-11 w-full rounded-md border border-ink-300 bg-white px-3 font-normal"
            >
              {disputeCategories.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
            {errors.category && <span className="mt-1 block text-sm font-normal text-danger">{errors.category}</span>}
          </label>
          <label className="block text-sm font-semibold text-ink-900" htmlFor="dispute-reason">
            Details
            <textarea
              id="dispute-reason"
              value={reason}
              rows={3}
              placeholder="For example: 12 of the 40 boxes arrived crushed."
              className={`mt-1.5 block w-full rounded-md border bg-white px-3 py-2 text-base font-normal text-ink-900 ${errors.reason ? 'border-danger' : 'border-ink-300'}`}
              onChange={(event) => setReason(event.target.value)}
            />
            {errors.reason && <span className="mt-1 block text-sm font-normal text-danger">{errors.reason}</span>}
          </label>
          <PhotoPicker id="dispute-photos" photos={photos} onChange={setPhotos} upload={api.uploadEvidence} />
          {errors.photos && <p className="text-sm text-danger">{errors.photos}</p>}
          <Button type="submit" className="w-fit" disabled={pending}>{pending ? 'Opening…' : 'Open a dispute'}</Button>
        </form>
      )}
    </Card>
  )
}
