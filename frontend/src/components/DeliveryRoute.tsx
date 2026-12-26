import { Check } from 'lucide-react'
import { cn, formatDateTime } from '../lib/format'
import type { ApiOrder } from '../types/catalog'

/** Where the buyer's own shipment goes from and to, and how far it has got. */
export function DeliveryRoute({ order }: { order: ApiOrder }) {
  const { supplier } = order.product
  const pickup = order.yourDeliveryMethod === 'pickup'
  const shipped = order.yourDeliveryStatus === 'shipped' || order.yourDeliveryStatus === 'delivered'
  const delivered = order.yourDeliveryStatus === 'delivered'
  const received = order.yourReceiptStatus === 'received'
  const stages = [
    { name: 'Paid', done: true, at: order.yourPaidAt, waiting: '' },
    { name: pickup ? 'Ready for pickup' : 'Shipped', done: shipped, at: order.yourShippedAt, waiting: order.allPaid ? 'Waiting for the supplier' : 'After every business has paid' },
    { name: pickup ? 'Handed over' : 'Delivered', done: delivered, at: order.yourDeliveredAt, waiting: 'The supplier marks this' },
    { name: 'Received', done: received, at: order.yourReceivedAt, waiting: 'You confirm this' },
  ]
  const next = stages.findIndex((stage) => !stage.done)

  return (
    <div className="mt-4 grid gap-6">
      {pickup ? (
        <div className="rounded-[10px] bg-ink-50 p-4">
          <p className="text-muted">Pick up from</p>
          <p className="font-bold">{supplier.name}</p>
          <p>{supplier.region}</p>
        </div>
      ) : (
        <ol aria-label="Delivery route" className="rounded-[10px] bg-ink-50 p-4">
          <Stop label="From" title={supplier.name} detail={supplier.region} />
          <Stop label="To" title="Your address" detail={order.yourShippingAddress || 'Not recorded for this order'} last />
        </ol>
      )}
      <ol aria-label="Delivery progress">
        {stages.map((stage, index) => (
          <li key={stage.name} aria-current={index === next ? 'step' : undefined} className="relative flex gap-3.5 pb-5 last:pb-0">
            {index < stages.length - 1 && (
              <span aria-hidden="true" className={cn('absolute top-[26px] -bottom-0.5 left-[11px] w-0.5', stages[index + 1].done ? 'bg-accent-700' : 'bg-line')} />
            )}
            <span aria-hidden="true" className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2', stage.done ? 'border-accent-700 bg-accent-700 text-white' : index === next ? 'border-accent-700 bg-white' : 'border-line bg-white')}>
              {stage.done && <Check className="size-3.5" strokeWidth={3} />}
            </span>
            <div className="min-w-0">
              <p className={cn('font-bold', !stage.done && index !== next && 'text-muted')}>{stage.name}</p>
              <p className="text-muted">{stage.done ? (stage.at ? <time dateTime={stage.at}>{formatDateTime(stage.at)}</time> : 'Done') : stage.waiting}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Stop({ label, title, detail, last = false }: { label: string; title: string; detail: string; last?: boolean }) {
  return (
    <li className={cn('relative flex gap-3.5', !last && 'pb-4')}>
      {!last && <span aria-hidden="true" className="absolute top-5 -bottom-1 left-[7px] border-l-2 border-dashed border-control-line" />}
      <span aria-hidden="true" className={cn('mt-1.5 size-4 shrink-0 rounded-full border-2 border-accent-700', last ? 'bg-accent-700' : 'bg-white')} />
      <div className="min-w-0">
        <p className="text-muted">{label}</p>
        <p className="font-bold">{title}</p>
        <p className="break-words">{detail}</p>
      </div>
    </li>
  )
}
