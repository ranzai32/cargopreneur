import { supplierContactLink } from '../../lib/contact'
import { Button } from '../Button'
import { Container } from '../Container'

export function SupplierNote() {
  return (
    <section aria-labelledby="supplier-note-heading" className="pb-section md:pb-section-lg">
      <Container>
        <div className="flex flex-col gap-x-10 gap-y-5 rounded-[20px] bg-white p-5 sm:px-10 sm:py-8 md:flex-row md:items-center">
          <div className="flex-1">
            <h2 id="supplier-note-heading" className="font-serif text-[32px] leading-[1.12] font-semibold tracking-[-0.01em] text-ink">
              Are you a supplier?
            </h2>
            <p className="mt-1 max-w-[60ch] text-lg text-ink-soft">
              Contact us. We will check your company and create your account. Only buyers can sign up on their own.
            </p>
          </div>
          <Button href={supplierContactLink} size="xl" className="shrink-0">Contact us</Button>
        </div>
      </Container>
    </section>
  )
}
