import { Container } from '../Container'
import { Section } from '../Section'
import { Pallet } from '../Pallet'
import type { CartonGroup } from '../Pallet'
import { SectionHeading } from './SectionHeading'

const steps: Array<{ title: string; body: string; groups: CartonGroup[] }> = [
  {
    title: 'You add your share',
    body: 'Order only what you will use. You can change it while the order is open.',
    groups: [{ count: 24, owner: 'mine' }],
  },
  {
    title: 'Others stack on top',
    body: 'Everyone sees the total, the price tiers, and the days left.',
    groups: [{ count: 24, owner: 'mine' }, { count: 43, owner: 'others' }],
  },
  {
    title: 'Minimum reached',
    body: 'The order closes to new businesses. Each one pays the wholesale price for its share and picks its own delivery.',
    groups: [{ count: 24, owner: 'mine' }, { count: 76, owner: 'others' }],
  },
  {
    title: 'Or the deadline passes',
    body: 'The order is cancelled, and nobody has to buy.',
    groups: [],
  },
]

export function HowItWorks() {
  return (
    <Section id="how-it-works" labelledBy="how-heading" className="bg-white">
      <Container>
        <SectionHeading id="how-heading">
          The minimum is shared.
          <br />
          Your order isn’t.
        </SectionHeading>
        <ul className="mt-11 grid gap-x-8 gap-y-11 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step) => (
            <li key={step.title}>
              <Pallet groups={step.groups} outline="#7d8781" gap="#fff" className="block h-auto w-full max-w-[270px]" />
              <h3 className="mt-4 font-serif text-2xl leading-tight font-semibold text-ink">{step.title}</h3>
              <p className="mt-1 text-lg leading-normal text-ink-soft">{step.body}</p>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  )
}
