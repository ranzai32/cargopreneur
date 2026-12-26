import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import glassCleaner from '../../assets/glass-cleaner.jpg'
import microfiberCloths from '../../assets/microfiber-cloths.jpg'
import { useAppState } from '../../lib/app-state'
import { formatMoney, formatQuantity } from '../../lib/format'
import { mediaUrl } from '../../lib/media'
import type { ApiProduct } from '../../types/catalog'
import { Container } from '../Container'
import { Section } from '../Section'
import { SectionHeading } from './SectionHeading'

// Two catalog products, with a photo to use until the supplier uploads one.
const featured = [
  { id: '77777777-7777-4777-8777-777777777705', photo: glassCleaner },
  { id: '77777777-7777-4777-8777-777777777706', photo: microfiberCloths },
]

type Item = { product: ApiProduct; photo: string }

/** Names and prices come from the catalog, so they stay right when a supplier edits them. */
export function Reorders() {
  const { loadProduct } = useAppState()
  const [items, setItems] = useState<Item[] | null>(null)

  useEffect(() => {
    let active = true
    Promise.all(
      featured.map(({ id, photo }) =>
        loadProduct(id).then(
          (product): Item | null => (product.priceTiers.length > 0 ? { product, photo } : null),
          () => null,
        ),
      ),
    ).then((loaded) => {
      if (active) setItems(loaded.filter((item) => item !== null))
    })
    return () => {
      active = false
    }
    // loadProduct changes whenever the signed-in user does; the products do not.
  }, [])

  if (items?.length === 0) return null

  return (
    <Section labelledBy="reorder-heading" className="pb-0 md:pb-0">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <SectionHeading id="reorder-heading">Things you reorder anyway</SectionHeading>
          <Link to="/catalog" className="rounded-sm py-2 text-lg font-bold text-accent-700 underline hover:text-accent-900">
            Browse the catalog
          </Link>
        </div>
        <ul className="mt-8 border-b border-line" aria-busy={items === null}>
          {items === null
            ? featured.map(({ id }) => <li key={id} className="h-[201px] border-t border-line" />)
            : items.map((item) => <ReorderRow key={item.product.id} {...item} />)}
        </ul>
      </Container>
    </Section>
  )
}

function ReorderRow({ product, photo }: Item) {
  const tiers = [...product.priceTiers].sort((a, b) => a.minQty - b.minQty)
  const first = tiers[0]
  const best = tiers[tiers.length - 1]

  return (
    <li className="border-t border-line">
      <Link
        to={`/catalog/${product.id}`}
        className="group flex flex-col gap-x-8 gap-y-4 rounded-sm py-[22px] text-lg leading-normal sm:flex-row sm:items-center"
      >
        <img
          src={product.imageUrl ? mediaUrl(product.imageUrl) : photo}
          alt=""
          className="h-[156px] w-[210px] shrink-0 rounded-xl object-cover"
        />
        <span className="min-w-0 flex-1">
          <strong className="block font-serif text-[1.75rem] leading-tight font-semibold text-ink group-hover:text-accent-700">
            {product.name}
          </strong>
          <span className="text-muted">
            {product.supplier.name}. {formatMoney(first.unitPrice)} once the pool has {formatQuantity(first.minQty, product.unit)}.
          </span>
        </span>
        {best !== first && (
          <span className="tabular-nums sm:text-right">
            <strong className="block font-serif text-5xl leading-none font-semibold tracking-[-0.02em] text-accent-700 lg:text-6xl">
              {formatMoney(best.unitPrice)}
            </strong>
            <span className="text-muted">at {formatQuantity(best.minQty, product.unit)}</span>
          </span>
        )}
      </Link>
    </li>
  )
}
