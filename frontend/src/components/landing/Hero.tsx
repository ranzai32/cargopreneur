import { useEffect, useState } from 'react'
import { exampleOrder, exampleProduct, exampleQuantity } from '../../mocks/exampleOrder'
import { cn, formatBusinesses, formatMoney, formatQuantity } from '../../lib/format'
import type { QuantityQuote } from '../../lib/pricing'
import { Button } from '../Button'
import { Container } from '../Container'
import { Pallet } from '../Pallet'

const cartonsPerLayer = 20
const fillDuration = 1500

type HeroProps = {
  qty: number
  quote: QuantityQuote
  onQtyChange: (qty: number) => void
}

export function Hero({ qty, quote, onQtyChange }: HeroProps) {
  const filled = useFillOnLoad()
  const { unit, tiers, moq } = exampleProduct
  const others = exampleOrder.collectedQty
  const drawn = Math.round(quote.pooledQty * filled)

  return (
    <section
      id="example"
      aria-labelledby="hero-heading"
      className="on-brand scroll-mt-16 bg-accent-700 text-white"
    >
      <Container className="grid items-center gap-10 pt-10 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:pt-7 lg:pb-16">
        <div>
          <h1
            id="hero-heading"
            className="font-serif text-[clamp(2.875rem,6vw,4.875rem)] leading-none font-semibold tracking-[-0.025em] text-balance"
          >
            Stack higher. Pay less.
          </h1>
          <p className="mt-5 max-w-[40ch] text-xl leading-normal text-on-brand-soft">
            Small businesses fill one wholesale order together. You add only the cartons you need.
          </p>

          <div className="mt-9 border-t border-brand-line pt-5">
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor="example-quantity" className="text-xl font-bold">
                Add your cartons
              </label>
              <output
                htmlFor="example-quantity"
                className="font-serif text-4xl leading-none font-semibold tabular-nums text-pool-mine"
              >
                {qty}
              </output>
            </div>
            <input
              id="example-quantity"
              type="range"
              className="block h-12 w-full cursor-pointer"
              style={{ accentColor: 'var(--color-pool-mine)' }}
              min={exampleQuantity.min}
              max={exampleQuantity.max}
              value={qty}
              aria-valuetext={formatQuantity(qty, unit)}
              onChange={(event) => onQtyChange(Number(event.target.value))}
            />
            <p aria-live="polite" className="min-h-14 text-lg leading-normal tabular-nums">
              {priceResult(quote, unit, exampleProduct.retailPrice)}
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button to="/orders" variant="highlight" size="xl">
              Join an order
            </Button>
            <Button to="/orders/new" variant="outlineOnBrand" size="xl">
              Create an order
            </Button>
          </div>
        </div>

        <div>
          <Pallet
            groups={[
              { count: Math.min(drawn, others), owner: 'others' },
              { count: Math.max(0, drawn - others), owner: 'mine' },
            ]}
            levels={tiers.map((tier) => tier.minQty / cartonsPerLayer)}
            viewBox="-190 -372 605 628"
            outline="#82bfae"
            gap="var(--color-accent-700)"
            tape
            className="block h-auto w-full"
            label={`A pallet with ${formatQuantity(quote.pooledQty, unit)}, ${qty} of them yours. ${tiers
              .map((tier) => `${formatMoney(tier.price)} each at ${tier.minQty}`)
              .join(', ')}. The minimum is ${moq}.`}
          >
            {tiers.map((tier) => {
              const y = 110 - (tier.minQty / cartonsPerLayer) * 40
              return (
                <g
                  key={tier.minQty}
                  className={cn('font-sans', drawn >= tier.minQty ? 'text-pool-mine' : 'text-on-brand-soft')}
                >
                  <path d={`M222 ${y}H262`} stroke="currentColor" strokeWidth="2" />
                  <text x="270" y={y + 4} fill="currentColor" className="text-[34px] font-bold sm:text-[29px]">
                    {formatMoney(tier.price)}
                  </text>
                  <text x="270" y={y + 28} className="fill-on-brand-soft text-[23px] sm:text-[18px]">
                    {tier.minQty === moq ? `${tier.minQty}, minimum` : formatQuantity(tier.minQty, unit)}
                  </text>
                </g>
              )
            })}
          </Pallet>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-base text-on-brand-soft">
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-3.5 rounded-[3px] bg-[#7dbba9]" />
              {formatBusinesses(exampleOrder.participantCount).replace(' ', ' other ')}
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-3.5 rounded-[3px] bg-pool-mine" />
              You
            </li>
            <li>Example order, kraft mailer boxes</li>
          </ul>
        </div>
      </Container>
    </section>
  )
}

/** Goes from 0 to 1 once after loading, or stays at 1 when motion is reduced. */
function useFillOnLoad() {
  const [filled, setFilled] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0,
  )

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    let start: number | null = null
    function step(now: number) {
      start ??= now
      const progress = Math.min(1, (now - start) / fillDuration)
      setFilled(1 - (1 - progress) ** 3)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [])

  return filled
}

function priceResult(quote: QuantityQuote, unit: string, retailPrice: number) {
  const more = (count: number) => `${count} more ${count === 1 ? unit : `${unit}s`}`
  if (quote.unitPrice === null) {
    return `${more(quote.shortfallToMinimum)} and the wholesale price unlocks.`
  }
  const now = `${formatMoney(quote.unitPrice)} each instead of ${formatMoney(retailPrice)} retail.`
  if (!quote.nextTier) return `${now} That is the lowest price.`
  return `${now} If the pool adds ${more(quote.nextTier.minQty - quote.pooledQty)}, it drops to ${formatMoney(quote.nextTier.price)}.`
}
