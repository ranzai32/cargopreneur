import { Button } from '../Button'
import { Container } from '../Container'
import { Pallet } from '../Pallet'

export function FinalCta() {
  return (
    <section aria-labelledby="cta-heading" className="bg-pool-mine">
      <Container className="grid items-center gap-x-14 gap-y-8 py-14 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div>
          <h2
            id="cta-heading"
            className="max-w-[11ch] font-serif text-[clamp(2.625rem,5.6vw,4.5rem)] leading-none font-semibold tracking-[-0.025em] text-balance text-ink"
          >
            There’s room on the pallet.
          </h2>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button to="/orders" size="xl">
              Join an order
            </Button>
            <Button to="/orders/new" variant="outlineInk" size="xl">
              Create an order
            </Button>
          </div>
        </div>
        <Pallet
          groups={[{ count: 67, owner: 'others' }]}
          brand
          outline="#6b4a12"
          gap="var(--color-pool-mine)"
          className="mx-auto block h-auto w-full max-w-[280px] md:mr-0 md:max-w-[380px]"
        />
      </Container>
    </section>
  )
}
