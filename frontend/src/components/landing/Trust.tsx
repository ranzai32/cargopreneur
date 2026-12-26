import { Container } from '../Container'
import { Section } from '../Section'
import { SectionHeading } from './SectionHeading'

const stages = [
  {
    title: 'Before listing',
    body: 'An admin reviews each supplier before its products appear in the catalog.',
  },
  {
    title: 'Before anything ships',
    body: 'An admin can cancel an order if the product, price, or deadline is unclear or wrong.',
  },
  {
    title: 'After delivery',
    body: 'Once your share is marked delivered, you can open a dispute. An admin decides it and can refund you.',
  },
]

export function Trust() {
  return (
    <Section id="trust" labelledBy="trust-heading">
      <Container>
        <SectionHeading id="trust-heading">A person checks every stage</SectionHeading>
        <dl className="mt-7 grid gap-x-12 gap-y-7 text-lg leading-normal md:grid-cols-3">
          {stages.map((stage) => (
            <div key={stage.title}>
              <dt className="text-xl font-bold text-ink">{stage.title}</dt>
              <dd className="mt-1 text-ink-soft">{stage.body}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </Section>
  )
}
