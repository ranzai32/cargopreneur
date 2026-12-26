import { exampleProduct } from '../../mocks/exampleOrder'
import { formatMoney, formatQuantity } from '../../lib/format'
import type { QuantityQuote } from '../../lib/pricing'
import { Container } from '../Container'
import { Section } from '../Section'
import { SectionHeading } from './SectionHeading'

const amountClass = 'font-serif text-[clamp(2.125rem,5vw,3.75rem)] leading-[1.1] font-semibold'

/** The example quantity from the hero at retail and at the pool price, to scale. */
export function PriceComparison({ qty, quote }: { qty: number; quote: QuantityQuote }) {
  const { retailPrice, moq, tiers, unit } = exampleProduct
  const unitPrice = quote.unitPrice ?? tiers[0].price
  const together = unitPrice * qty

  return (
    <Section labelledBy="prices-heading">
      <Container>
        <SectionHeading id="prices-heading">
          The same {qty === 1 ? unit : formatQuantity(qty, unit)}, two prices
        </SectionHeading>
        <dl className="mt-9 grid gap-3 text-lg text-ink tabular-nums">
          <div className="rounded-xl bg-[#e3ddcf] px-5 py-5 sm:px-7">
            <dt className="font-semibold">On your own, at retail</dt>
            <dd className={amountClass}>{formatMoney(quote.retailTotal)}</dd>
          </div>
          <div className="flex gap-3">
            <div
              className="shrink-0 rounded-xl bg-accent-700 px-5 py-5 text-white sm:px-7"
              style={{ width: `${(unitPrice / retailPrice) * 100}%` }}
            >
              <dt className="font-semibold">In the pool, at {formatMoney(unitPrice)} each</dt>
              <dd className={amountClass}>{formatMoney(together)}</dd>
            </div>
            <div className="min-w-0 flex-1 rounded-xl bg-pool-mine px-2.5 py-5 sm:px-5">
              <dt className="font-semibold">You keep</dt>
              <dd className="font-serif text-[clamp(1rem,4.6vw,1.125rem)] sm:text-[clamp(1.25rem,3.4vw,2.5rem)] leading-[1.6] font-semibold">
                {formatMoney(quote.retailTotal - together)}
              </dd>
            </div>
          </div>
        </dl>
        <p className="mt-4 text-muted">
          Example prices, before delivery.
          {quote.unitPrice === null && ` The pool price applies once the order reaches ${formatQuantity(moq, unit)}.`}
        </p>
      </Container>
    </Section>
  )
}
