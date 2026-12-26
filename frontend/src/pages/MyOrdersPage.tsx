import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { Container } from '../components/Container'
import { OrderPallet } from '../components/OrderPallet'
import { PageLayout } from '../components/PageLayout'
import { Pallet } from '../components/Pallet'
import { useAppState } from '../lib/app-state'
import { cn, formatDay, formatMoney, formatQuantity } from '../lib/format'
import { myOrderState, myOrderSteps, myOrderTotal, useMyOrders } from '../lib/my-orders'
import type { MyOrderGroup, MyOrderState } from '../lib/my-orders'
import type { ApiOrder } from '../types/catalog'

type Item = { order: ApiOrder; state: MyOrderState }

export function MyOrdersPage() {
  const { ready, user } = useAppState()
  const { orders, error } = useMyOrders()
  const navigate = useNavigate()

  useEffect(() => {
    document.title = 'My orders · CargoPrener'
  }, [])

  const items = (orders ?? []).map((order): Item => ({ order, state: myOrderState(order) }))
  const inGroup = (group: MyOrderGroup) => items.filter((item) => item.state.group === group)
  const action = inGroup('action')
  const delivery = inGroup('delivery')
  const filling = inGroup('filling').sort((a, b) => a.order.deadline.localeCompare(b.order.deadline))
  const finished = inGroup('finished')

  return (
    <PageLayout>
      <Container className="pt-8 pb-18 text-[17px] leading-normal text-ink sm:pt-11">
        <h1 className="font-serif text-[40px] leading-[1.05] font-semibold tracking-[-0.02em] sm:text-5xl">My orders</h1>
        <p className="mt-2 max-w-[52ch] text-[19px] text-ink-soft">Every order you are part of, from the first carton to delivery.</p>

        {ready && !user && (
          <EmptyPanel title="Log in to see your orders" text="Your orders, payments and deliveries are kept with your business account.">
            <Button size="xl" onClick={() => navigate('/login', { state: { from: '/my-orders' } })}>Log in</Button>
          </EmptyPanel>
        )}
        {user && error && <p role="alert" className="mt-7 text-danger">{error}</p>}
        {(!ready || (user && !orders && !error)) && <p role="status" className="mt-7 text-ink-soft">Loading your orders…</p>}
        {orders?.length === 0 && (
          <EmptyPanel title="Nothing on your pallet yet" text="Join an open order with only what you need, or start one for others to join.">
            <Button to="/orders" size="xl">See open orders</Button>
          </EmptyPanel>
        )}

        {action.length > 0 && (
          <section aria-labelledby="action-heading" className="mt-9">
            <GroupHeading id="action-heading" count={action.length}>Waiting for you</GroupHeading>
            <ul className="mt-4 grid gap-6">
              {action.map((item) => <li key={item.order.id}><ActionPanel {...item} /></li>)}
            </ul>
          </section>
        )}
        <CardGroup id="delivery-heading" title="Paid and on the way" items={delivery} />
        <CardGroup id="filling-heading" title="Still filling up" items={filling} />
        {finished.length > 0 && (
          <section aria-labelledby="finished-heading" className="mt-12">
            <GroupHeading id="finished-heading" count={finished.length}>Finished</GroupHeading>
            <ul className="mt-4 border-b border-line">
              {finished.map((item) => <li key={item.order.id} className="border-t border-line"><FinishedRow {...item} /></li>)}
            </ul>
          </section>
        )}
      </Container>
    </PageLayout>
  )
}

function GroupHeading({ id, count, children }: { id: string; count: number; children: string }) {
  return (
    <h2 id={id} className="scroll-mt-20 font-serif text-[28px] leading-tight font-semibold tracking-[-0.01em] sm:text-[32px]">
      {children} <span className="font-sans text-xl font-normal tracking-normal text-muted tabular-nums">{count}</span>
    </h2>
  )
}

/** The one thing the buyer has to do next, on the dark panel. */
function ActionPanel({ order, state }: Item) {
  const paid = order.yourPaymentStatus === 'paid'
  return (
    <article className="on-brand grid items-center gap-x-12 gap-y-6 rounded-[20px] bg-accent-700 p-5 text-white sm:px-10 sm:py-8 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="font-bold text-pool-mine">{state.headline}</p>
        <h3 className="mt-1.5 font-serif text-[clamp(1.875rem,3.4vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance break-words">
          <Link to={`/orders/${order.id}`} className="hover:underline">{order.product.name}</Link>
        </h3>
        <p className="mt-1 text-on-brand-soft">{order.product.supplier.name}</p>
        <p className="mt-4 text-xl leading-snug">{state.detail}</p>
        <Steps order={order} state={state} onBrand />
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          {state.action && (
            <Button to={state.action.to} variant="highlight" size="xl" className="w-full sm:w-auto">
              {state.action.label}
              <span className="sr-only">{order.product.name}</span>
            </Button>
          )}
          <Share order={order} note={paid ? 'paid' : 'before delivery'} className="text-on-brand-soft" />
        </div>
      </div>
      <div className="hidden md:block">
        <OrderPallet order={order} onBrand className="block h-[260px] w-[260px]" />
      </div>
    </article>
  )
}

function CardGroup({ id, title, items }: { id: string; title: string; items: Item[] }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby={id} className="mt-12">
      <GroupHeading id={id} count={items.length}>{title}</GroupHeading>
      <ul className="mt-4 grid gap-6 md:grid-cols-2">
        {items.map((item) => <li key={item.order.id} className="min-w-0"><OrderCard {...item} /></li>)}
      </ul>
    </section>
  )
}

function OrderCard({ order, state }: Item) {
  const paid = order.yourPaymentStatus === 'paid'
  return (
    <article className="relative flex h-full flex-col rounded-2xl bg-white p-5 has-[a:hover]:shadow-card sm:px-7 sm:py-6.5">
      <div className="flex items-start justify-between gap-3 sm:gap-5">
        <div className="min-w-0">
          <p className="text-[19px] font-bold text-accent-700">{state.headline}</p>
          <h3 className="mt-1 font-serif text-2xl leading-[1.14] font-semibold text-balance break-words sm:text-[28px]">
            {/* The link covers the whole card. */}
            <Link to={`/orders/${order.id}`} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-3 focus-visible:after:outline-accent-700">
              {order.product.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-muted">{order.product.supplier.name}</p>
        </div>
        <div className="shrink-0">
          <OrderPallet order={order} className="block size-20 min-[360px]:size-28 lg:size-36" />
        </div>
      </div>
      <p className="mt-4 mb-5 text-ink-soft">{state.detail}</p>
      <div className="mt-auto">
        <Steps order={order} state={state} />
        <Share order={order} note={paid ? 'paid' : 'before delivery'} className="mt-4 border-t border-ink-100 pt-4 text-ink" />
      </div>
    </article>
  )
}

function FinishedRow({ order, state }: Item) {
  const total = order.yourPaymentStatus === 'paid' ? myOrderTotal(order) : null
  return (
    <Link to={`/orders/${order.id}`} className="group flex flex-col gap-x-8 gap-y-1 rounded-sm py-4 sm:flex-row sm:items-center sm:justify-between">
      <span className="min-w-0">
        <strong className="block font-serif text-[22px] leading-tight font-semibold break-words group-hover:text-accent-700">{order.product.name}</strong>
        <span className="block text-muted">{state.headline}. {state.detail}</span>
        <span className="block text-muted">Order started {formatDay(order.createdAt)}</span>
      </span>
      <span className="shrink-0 tabular-nums sm:text-right">
        {formatQuantity(order.yourQuantity ?? 0, order.product.unit)}
        <strong className="ml-3 sm:ml-0 sm:block">{total === null ? 'Not paid' : `${formatMoney(total)} paid`}</strong>
      </span>
    </Link>
  )
}

function Share({ order, note, className }: { order: ApiOrder; note: string; className: string }) {
  const total = myOrderTotal(order)
  return (
    <p className={cn('tabular-nums', className)}>
      Your share: {formatQuantity(order.yourQuantity ?? 0, order.product.unit)}
      {total !== null && <>, <strong>{formatMoney(total)}</strong> {note}</>}
    </p>
  )
}

function Steps({ order, state, onBrand = false }: { order: ApiOrder; state: MyOrderState; onBrand?: boolean }) {
  const steps = myOrderSteps(order)
  return (
    <ol aria-label="Order progress" className={cn('grid grid-cols-5 gap-1.5', onBrand && 'mt-5 max-w-xl')}>
      {steps.map((step, index) => {
        const done = index < state.stepsDone
        const next = index === state.stepsDone
        return (
          <li key={step} aria-current={next ? 'step' : undefined} className="min-w-0">
            <span
              aria-hidden="true"
              className={cn(
                'block h-1.5 rounded-full',
                done ? (onBrand ? 'bg-pool-mine' : 'bg-accent-700') : onBrand ? 'bg-brand-line' : 'bg-ink-100',
              )}
            />
            <span
              className={cn(
                'mt-1.5 block text-xs leading-tight max-[359px]:sr-only lg:text-sm',
                next && 'font-bold',
                onBrand ? (done || next ? 'text-white' : 'text-on-brand-soft') : done || next ? 'text-ink' : 'text-muted',
              )}
            >
              {step}
              {done && <span className="sr-only">, done</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function EmptyPanel({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="mt-8 flex flex-col gap-x-10 gap-y-5 rounded-[20px] bg-white p-5 sm:px-10 sm:py-8 md:flex-row md:items-center">
      <Pallet groups={[]} levels={[2]} outline="#7d8781" gap="none" className="h-[150px] w-[190px] shrink-0" />
      <div className="flex-1">
        <h2 className="font-serif text-[32px] leading-[1.12] font-semibold tracking-[-0.01em]">{title}</h2>
        <p className="mt-1 text-lg text-ink-soft">{text}</p>
      </div>
      {children}
    </section>
  )
}
