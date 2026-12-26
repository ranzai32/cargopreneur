import { useEffect, useState } from 'react'
import type { ApiOrder } from '../types/catalog'
import { onOrdersChanged } from './api'
import { isApiError, useAppState } from './app-state'
import { deliveryChoice } from './delivery'
import { daysUntil, formatDay, formatDaysLeft, formatMoney, formatNumber, formatQuantity } from './format'
import { resolveTier } from './pricing'

/** Where an order belongs on the My orders page. */
export type MyOrderGroup = 'action' | 'delivery' | 'filling' | 'finished'

export type MyOrderState = {
  group: MyOrderGroup
  headline: string
  detail: string
  /** How many of the steps in `myOrderSteps` are behind this order. */
  stepsDone: number
  action?: { label: string; to: string }
}

export function myOrderSteps(order: ApiOrder) {
  return order.yourDeliveryMethod === 'pickup'
    ? ['Filled', 'Paid', 'Ready', 'Handed over', 'Received']
    : ['Filled', 'Paid', 'Shipped', 'Delivered', 'Received']
}

/** What is happening with your share of an order, and what you can do about it. */
export function myOrderState(order: ApiOrder): MyOrderState {
  const { unit } = order.product
  const page = `/orders/${order.id}`
  const paid = order.yourPaymentStatus === 'paid'
  const pickup = order.yourDeliveryMethod === 'pickup'
  const shipped = order.yourDeliveryStatus === 'shipped'
  const delivered = order.yourDeliveryStatus === 'delivered'
  const received = order.yourReceiptStatus === 'received'
  const refunded = order.yourRefundedAmount ?? 0

  if (order.status === 'cancelled') {
    return {
      group: 'finished',
      headline: 'Cancelled',
      detail: refunded > 0
        ? `${formatMoney(refunded)} was refunded to you.`
        : `It closed with ${formatNumber(order.collectedQty)} of ${formatQuantity(order.moq, unit)}.`,
      stepsDone: 0,
    }
  }
  if (order.status === 'open') {
    const missing = Math.max(0, order.moq - order.collectedQty)
    return {
      group: 'filling',
      headline: `${formatQuantity(missing, unit)} to go`,
      detail: `${formatDaysLeft(daysUntil(order.deadline.slice(0, 10)))}. Closes ${formatDay(order.deadline)}.`,
      stepsDone: 0,
    }
  }
  if (!paid) {
    return order.status === 'confirmed'
      ? {
          group: 'action',
          headline: 'Ready to pay',
          detail: 'The minimum is reached. Choose your delivery and check out.',
          stepsDone: 1,
          action: { label: 'Go to checkout', to: `${page}/checkout` },
        }
      : { group: 'finished', headline: 'Closed', detail: 'This order went ahead without your payment.', stepsDone: 1 }
  }
  if ((order.disputes ?? []).some((dispute) => dispute.status === 'open')) {
    return { group: 'delivery', headline: 'Dispute open', detail: 'An admin reviews it and decides.', stepsDone: received ? 5 : 4 }
  }
  if (received || order.status === 'completed') {
    return {
      group: 'finished',
      headline: 'Received',
      detail: refunded > 0
        ? `${formatMoney(refunded)} was refunded to you after a dispute.`
        : order.yourReceivedAt ? `Confirmed ${formatDay(order.yourReceivedAt)}.` : 'This one is done.',
      stepsDone: 5,
    }
  }
  if (delivered) {
    return {
      group: 'action',
      headline: pickup ? 'Handed over to you' : 'Delivered',
      detail: 'Check the goods, then confirm that you received them.',
      stepsDone: 4,
      action: { label: 'Check and confirm', to: page },
    }
  }
  if (shipped) {
    return pickup
      ? { group: 'delivery', headline: 'Ready for pickup', detail: `Collect it from ${order.product.supplier.name}, ${order.product.supplier.region}.`, stepsDone: 3 }
      : { group: 'delivery', headline: 'On its way', detail: 'The supplier marks it delivered when it arrives.', stepsDone: 3 }
  }
  return order.allPaid
    ? { group: 'delivery', headline: 'Being prepared', detail: 'Everyone has paid, so the supplier can ship now.', stepsDone: 2 }
    : { group: 'delivery', headline: 'You have paid', detail: 'The supplier ships after every business in the order has paid.', stepsDone: 2 }
}

/** What you paid, or your share at the price the pool has reached plus the delivery you chose. */
export function myOrderTotal(order: ApiOrder): number | null {
  if (typeof order.yourAmountPaid === 'number') return order.yourAmountPaid
  const quantity = order.yourQuantity ?? 0
  const tier = resolveTier(order.collectedQty, order.product.priceTiers.map((item) => ({ minQty: item.minQty, price: item.unitPrice })))
  if (!tier) return null
  const delivery = order.yourShippingFee ?? deliveryChoice(order.yourDeliveryMethod, quantity)?.price ?? 0
  return tier.price * quantity + delivery
}

type LoadOrders = (status?: string) => Promise<ApiOrder[]>

// The header is mounted again on every page. This keeps its count steady while
// it reloads, and lets the header and the page share one request.
let remembered: { userId: string; orders: ApiOrder[] } | null = null
let pending: { load: LoadOrders; result: Promise<ApiOrder[]> } | null = null

function loadShared(load: LoadOrders) {
  if (pending?.load === load) return pending.result
  const result = load('all').then((items) => items.filter((item) => item.yourQuantity))
  const current = { load, result }
  pending = current
  const clear = () => {
    if (pending === current) pending = null
  }
  result.then(clear, clear)
  return result
}

/** The orders the signed-in business is part of, newest first. */
export function useMyOrders() {
  const { user, loadOrders } = useAppState()
  const userId = user?.id ?? ''
  const [loaded, setLoaded] = useState(remembered)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!userId) return
    let active = true
    function refresh() {
      loadShared(loadOrders)
        .then((orders) => {
          if (!active) return
          remembered = { userId, orders }
          setLoaded(remembered)
          setError('')
        })
        .catch((reason) => {
          if (active) setError(isApiError(reason) ? reason.message : 'Your orders could not be loaded')
        })
    }
    refresh()
    const stop = onOrdersChanged(() => {
      pending = null
      refresh()
    })
    return () => {
      active = false
      stop()
    }
  }, [loadOrders, userId])

  const orders = userId && loaded?.userId === userId ? loaded.orders : null
  return { orders, error }
}

export function needsYou(orders: ApiOrder[] | null) {
  return (orders ?? []).filter((order) => myOrderState(order).group === 'action').length
}
