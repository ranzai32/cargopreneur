import type { NotificationKind } from '../types/catalog'

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

const number = new Intl.NumberFormat('en-US')

export function formatMoney(value: number): string {
  return money.format(value)
}

export function formatNumber(value: number): string {
  return number.format(value)
}

export function formatQuantity(count: number, unit: string): string {
  return `${formatNumber(count)} ${count === 1 ? unit : pluralUnit(unit)}`
}

export function pluralUnit(unit: string) {
  if (unit.endsWith('s')) return unit
  if (/[sxz]$/.test(unit) || unit.endsWith('ch') || unit.endsWith('sh')) return `${unit}es`
  return `${unit}s`
}

export function formatBusinesses(count: number): string {
  return `${formatNumber(count)} ${count === 1 ? 'business' : 'businesses'}`
}

/** A yyyy-mm-dd date as "Jan 9, 2027", without shifting it between time zones. */
export function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return ''
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** A typed positive whole number, or null if it isn't one. */
export function wholeNumber(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1) return null
  return Number(trimmed)
}

export function daysUntil(isoDate: string, now = new Date()): number {
  const [year, month, day] = isoDate.split('-').map(Number)
  if (!year || !month || !day) return 0
  const end = new Date(year, month - 1, day, 23, 59, 59, 999)
  const diff = end.getTime() - now.getTime()
  if (diff <= 0) return 0
  return Math.ceil(diff / 86_400_000)
}

export function formatDisputeDecision(decision: 'buyer' | 'supplier' | '' | null | undefined): string {
  if (decision === 'buyer') return "Resolved in the buyer's favour"
  if (decision === 'supplier') return "Resolved in the supplier's favour"
  return 'Resolved'
}

export const disputeCategories = [
  { value: 'damaged', label: 'Goods arrived damaged' },
  { value: 'short', label: 'Fewer units than paid for' },
  { value: 'wrong_item', label: 'Wrong product' },
  { value: 'not_delivered', label: 'Marked delivered, but never arrived' },
  { value: 'other', label: 'Something else' },
] as const

export function formatDisputeCategory(category: string | null | undefined): string {
  return disputeCategories.find((item) => item.value === category)?.label ?? 'Something else'
}

/** One short status line for a dispute, as buyers, suppliers and admins see it. */
export function formatDisputeStatus(dispute: {
  status: string
  decision: string
  supplierResponse?: string
  messages?: Array<{ authorRole: string }>
}): string {
  if (dispute.status === 'withdrawn') return 'Withdrawn by the buyer'
  if (dispute.status === 'resolved') return formatDisputeDecision(dispute.decision as 'buyer' | 'supplier' | '')
  const last = dispute.messages?.[dispute.messages.length - 1]?.authorRole
  if (last === 'buyer') return 'Open · buyer replied'
  if (last === 'supplier') return 'Open · supplier replied'
  if (last === 'admin') return 'Open · admin asked a question'
  return dispute.supplierResponse ? 'Open · supplier responded' : 'Open · waiting for the supplier'
}

export function formatDeliveryStatus(status: 'pending' | 'shipped' | 'delivered' | null | undefined): string {
  if (status === 'shipped') return 'Shipped'
  if (status === 'delivered') return 'Delivered'
  return 'Pending'
}

export function formatReceiptStatus(status: 'pending' | 'received' | null | undefined): string {
  if (status === 'received') return 'Received'
  return 'Not confirmed'
}

export function formatDaysLeft(days: number): string {
  if (days <= 0) return 'Deadline passed'
  // daysUntil counts today, so the deadline day itself is 1.
  if (days === 1) return 'Last day'
  if (days === 2) return '1 day left'
  return `${days - 1} days left`
}

export function formatNotification(kind: NotificationKind, productName: string): string {
  switch (kind) {
    case 'order_created':
      return `Your order for ${productName} was created. Other businesses can join it now.`
    case 'order_confirmed':
      return `Your order for ${productName} reached its minimum. You can pay now.`
    case 'order_cancelled':
      return `Your order for ${productName} was cancelled.`
    case 'payment_received':
      return `Payment received for ${productName}.`
    case 'shipment_sent':
      return `Your ${productName} shipment is on its way.`
    case 'shipment_delivered':
      return `Your ${productName} shipment was delivered.`
    case 'dispute_opened':
      return `A dispute was opened on the ${productName} order.`
    case 'dispute_resolved':
      return `A dispute on the ${productName} order was decided.`
    case 'dispute_responded':
      return `The supplier responded to the dispute on the ${productName} order.`
    case 'dispute_withdrawn':
      return `The buyer withdrew a dispute on the ${productName} order.`
    case 'dispute_message':
      return `New message in the dispute on the ${productName} order.`
    case 'supplier_order_created':
      return `New order for ${productName}. Businesses can join until the deadline.`
    case 'supplier_order_joined':
      return `Another business joined the ${productName} order.`
    case 'supplier_order_confirmed':
      return `The ${productName} order reached its minimum. Buyers can pay now.`
    case 'supplier_payment_received':
      return `A buyer paid for the ${productName} order.`
    case 'supplier_order_ready':
      return `Everyone paid for the ${productName} order. It's ready to ship.`
    case 'supplier_order_cancelled':
      return `The ${productName} order was cancelled.`
    case 'receipt_auto_confirmed':
      return `Receipt of your ${productName} order was confirmed automatically, 7 days after delivery.`
  }
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
