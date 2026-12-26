import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { Container } from '../components/Container'
import { OrderPallet } from '../components/OrderPallet'
import { PageLayout } from '../components/PageLayout'
import { Pallet } from '../components/Pallet'
import { isApiError, useAppState } from '../lib/app-state'
import { cn, daysUntil, formatBusinesses, formatDaysLeft, formatMoney, formatNumber, formatQuantity } from '../lib/format'
import { resolveTier } from '../lib/pricing'
import type { ApiOrder } from '../types/catalog'

const statuses = [
  { value: 'open', label: 'Open', empty: 'No open orders right now', hint: 'Start one below, and other businesses can join it.' },
  { value: 'confirmed', label: 'Confirmed', empty: 'No confirmed orders', hint: 'Orders move here when the minimum is reached.' },
  { value: 'cancelled', label: 'Cancelled', empty: 'No cancelled orders', hint: 'Orders move here when the deadline passes before the minimum is reached.' },
  { value: 'all', label: 'All', empty: 'No orders yet', hint: 'Start one below, and other businesses can join it.' },
]

const sorts = [
  { value: 'minimum', label: 'Closest to the minimum' },
  { value: 'deadline', label: 'Closing soonest' },
]

export function OrdersPage() {
  const { loadOrders } = useAppState()
  const [params, setParams] = useSearchParams()
  const status = statuses.find((item) => item.value === params.get('status')) ?? statuses[0]
  const sort = sorts.find((item) => item.value === params.get('sort')) ?? sorts[0]
  const [loaded, setLoaded] = useState<{ status: string; items: ApiOrder[] } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Open orders · CargoPrener'
  }, [])

  useEffect(() => {
    let cancel = false
    setError('')
    loadOrders(status.value)
      .then((items) => {
        if (!cancel) setLoaded({ status: status.value, items })
      })
      .catch((reason) => {
        if (!cancel) setError(isApiError(reason) ? reason.message : 'Orders could not be loaded')
      })
    return () => {
      cancel = true
    }
  }, [loadOrders, status.value])

  function update(key: string, value: string, fallback: string) {
    const next = new URLSearchParams(params)
    if (value === fallback) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: key === 'sort' })
  }

  const orders = !error && loaded?.status === status.value ? sortOrders(loaded.items, sort.value) : null
  // Only an order that can still be joined gets the large panel.
  const featured = orders?.[0] && isJoinable(orders[0]) ? orders[0] : null
  const rest = featured ? orders?.slice(1) : orders
  const sortable = status.value === 'open' || status.value === 'all'

  return (
    <PageLayout>
      <Container className="pt-8 pb-18 text-[17px] leading-normal text-ink sm:pt-11">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
          <div>
            <h1 className="font-serif text-[40px] leading-[1.05] font-semibold tracking-[-0.02em] sm:text-5xl">Open orders</h1>
            <p className="mt-2 max-w-[52ch] text-[19px] text-ink-soft">
              Add only what you need. If the minimum is reached before the deadline, everyone pays the wholesale price.
            </p>
          </div>
          <Button to="/orders/new" variant="outline" size="xl" className="shrink-0">Create an order</Button>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line">
          <div role="group" aria-label="Order status" className="flex flex-wrap gap-x-5 sm:gap-x-6.5">
            {statuses.map((item) => {
              const active = item === status
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  className={cn(
                    '-mb-px cursor-pointer border-b-3 py-3 font-semibold',
                    active ? 'border-accent-700 text-accent-700' : 'border-transparent text-muted hover:text-ink',
                  )}
                  onClick={() => update('status', item.value, 'open')}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
          {sortable && (
            <label className="flex items-center gap-2.5 pb-2 text-muted">
              Sort by
              <select
                value={sort.value}
                onChange={(event) => update('sort', event.target.value, 'minimum')}
                className="h-11 cursor-pointer rounded-md border border-control-line bg-white px-2.5 font-semibold text-ink"
              >
                {sorts.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
          )}
        </div>

        {error && <p role="alert" className="mt-7 text-danger">{error}</p>}
        {!error && !orders && <p role="status" className="mt-7 text-ink-soft">Loading orders…</p>}
        {orders?.length === 0 && (
          <div className="pt-14 pb-10">
            <h2 className="font-serif text-3xl font-semibold">{status.empty}</h2>
            <p className="mt-1.5 text-ink-soft">{status.hint}</p>
          </div>
        )}

        {featured && <FeaturedOrder order={featured} label={sort.label} />}
        {rest && rest.length > 0 && (
          <ul className="mt-6 grid gap-6 md:grid-cols-2">
            {rest.map((order) => <li key={order.id} className="min-w-0"><OrderCard order={order} /></li>)}
          </ul>
        )}

        <section className="mt-6 flex flex-col gap-x-10 gap-y-5 rounded-[20px] bg-pool-mine p-5 sm:px-10 sm:py-6.5 md:flex-row md:items-center">
          <Pallet groups={[]} levels={[2]} outline="#6b4a12" gap="none" className="h-[150px] w-[190px] shrink-0" />
          <div className="flex-1">
            <h2 className="font-serif text-[32px] leading-[1.12] font-semibold tracking-[-0.01em]">Don’t see what you need?</h2>
            <p className="mt-1 text-lg">Start a pallet with your own quantity, and others can join it.</p>
          </div>
          <Button to="/orders/new" size="xl" className="shrink-0">Create an order</Button>
        </section>
      </Container>
    </PageLayout>
  )
}

function FeaturedOrder({ order, label }: { order: ApiOrder; label: string }) {
  return (
    <article className="on-brand mt-7 grid items-center gap-x-12 gap-y-7 rounded-[20px] bg-accent-700 p-5 text-white sm:px-10 sm:py-9 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="flex flex-wrap gap-x-5 gap-y-0.5 text-on-brand-soft">
          <span className="font-bold text-pool-mine">{label}</span>
          <span>{daysLeft(order)}</span>
          <span>{formatBusinesses(order.participantCount)} in</span>
        </p>
        <h2 className="mt-2.5 font-serif text-[clamp(2.125rem,4vw,3rem)] leading-[1.06] font-semibold tracking-[-0.02em] text-balance break-words">
          {order.product.name}
        </h2>
        <p className="mt-1 text-on-brand-soft">{order.product.supplier.name}</p>
        <Progress order={order} className="mt-5 text-[22px] leading-[1.35]" strong="text-pool-mine" soft="text-on-brand-soft" />
        <Tiers order={order} onBrand />
        <OrderLink order={order} onBrand />
      </div>
      <OrderPallet order={order} onBrand className="mx-auto block h-[280px] w-full max-w-[380px] sm:h-[400px]" />
    </article>
  )
}

function OrderCard({ order }: { order: ApiOrder }) {
  const open = order.status === 'open'
  return (
    <article className="flex h-full flex-col gap-4.5 rounded-2xl bg-white p-5 sm:px-7 sm:py-6.5">
      <div className="flex items-start justify-between gap-3 sm:gap-5">
        <div className="min-w-0">
          {open ? (
            <p className="text-muted">{daysLeft(order)}, {formatBusinesses(order.participantCount)} in</p>
          ) : (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
              <StatusBadge status={order.status} />
              {formatBusinesses(order.participantCount)}
            </p>
          )}
          <h2 className="mt-1 font-serif text-2xl leading-[1.14] font-semibold text-balance break-words sm:text-[28px]">{order.product.name}</h2>
          <p className="mt-0.5 text-muted">{order.product.supplier.name}</p>
        </div>
        <div className="shrink-0">
          <OrderPallet order={order} className="block size-28 sm:size-[170px] md:size-32 lg:size-[170px]" />
        </div>
      </div>
      <Progress order={order} className="text-[19px]" strong="text-accent-700" soft="text-muted" />
      <Tiers order={order} />
      <OrderLink order={order} />
    </article>
  )
}

function Progress({ order, className, strong, soft }: { order: ApiOrder; className: string; strong: string; soft: string }) {
  const { headline, detail } = progressText(order)
  return (
    <div className={className}>
      <p><strong className={strong}>{headline}</strong> {detail}</p>
      {order.yourQuantity ? <p className={cn('text-[17px]', soft)}>Your share: {formatQuantity(order.yourQuantity, order.product.unit)}</p> : null}
    </div>
  )
}

function progressText(order: ApiOrder) {
  const { unit, priceTiers } = order.product
  const counts = `${formatNumber(order.collectedQty)} of ${formatNumber(order.moq)}`
  if (order.status === 'cancelled') {
    return { headline: 'Order cancelled.', detail: `${counts} were in.` }
  }
  const missing = order.moq - order.collectedQty
  if (missing > 0) return { headline: `${formatQuantity(missing, unit)} to go.`, detail: `${counts} are in.` }
  const tier = resolveTier(order.collectedQty, priceTiers.map((item) => ({ minQty: item.minQty, price: item.unitPrice })))
  return {
    headline: 'Minimum reached.',
    detail: `${formatQuantity(order.collectedQty, unit)} in${tier ? `, at ${formatMoney(tier.price)} each` : ''}.`,
  }
}

function Tiers({ order, onBrand = false }: { order: ApiOrder; onBrand?: boolean }) {
  const tiers = [...order.product.priceTiers].sort((a, b) => a.minQty - b.minQty)
  if (tiers.length === 0) return null
  return (
    <ul
      aria-label="Price tiers"
      className={cn(
        'flex flex-wrap gap-y-3 border-t tabular-nums',
        onBrand ? 'mt-5.5 gap-x-9 border-brand-line pt-4.5' : 'gap-x-7.5 border-ink-100 pt-4',
      )}
    >
      {tiers.map((tier) => (
        <li key={tier.minQty}>
          <strong className={cn('block leading-tight', onBrand ? 'text-2xl' : 'text-xl')}>{formatMoney(tier.unitPrice)}</strong>
          <span className={onBrand ? 'text-on-brand-soft' : 'text-muted'}>at {formatQuantity(tier.minQty, order.product.unit)}</span>
        </li>
      ))}
    </ul>
  )
}

function OrderLink({ order, onBrand = false }: { order: ApiOrder; onBrand?: boolean }) {
  const joining = isJoinable(order) && !order.yourQuantity
  const label = joining ? 'Join this order' : order.yourQuantity ? 'View your order' : 'View this order'
  return (
    <Button
      to={`/orders/${order.id}`}
      size="xl"
      variant={onBrand ? 'highlight' : joining ? 'primary' : 'outline'}
      className={onBrand ? 'mt-6.5 w-full sm:w-auto' : 'mt-auto w-full'}
    >
      {label}
      <span className="sr-only">{order.product.name}</span>
    </Button>
  )
}

function daysUntilDeadline(order: ApiOrder) {
  return daysUntil(order.deadline.slice(0, 10))
}

function daysLeft(order: ApiOrder) {
  return formatDaysLeft(daysUntilDeadline(order))
}

function isJoinable(order: ApiOrder) {
  return order.status === 'open' && daysUntilDeadline(order) > 0
}

/** Orders that can be joined first, in the chosen order; the rest stay newest first. */
function sortOrders(orders: ApiOrder[], sort: string) {
  const filled = (order: ApiOrder) => order.collectedQty / order.moq
  const byMinimum = (a: ApiOrder, b: ApiOrder) => filled(b) - filled(a)
  const byDeadline = (a: ApiOrder, b: ApiOrder) => a.deadline.localeCompare(b.deadline)
  const joinable = orders.filter(isJoinable).sort((a, b) =>
    sort === 'deadline' ? byDeadline(a, b) || byMinimum(a, b) : byMinimum(a, b) || byDeadline(a, b),
  )
  return [...joinable, ...orders.filter((order) => !isJoinable(order))]
}

export function StatusBadge({ status }: { status: ApiOrder['status'] }) {
  const tone = status === 'open' ? 'accent' : status === 'cancelled' ? 'neutral' : 'success'
  const label = status === 'open'
    ? 'Open'
    : status === 'confirmed'
      ? 'Confirmed'
      : status === 'paid'
        ? 'Paid'
        : status === 'completed'
          ? 'Completed'
          : 'Cancelled'
  return <Badge tone={tone}>{label}</Badge>
}
