import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { Container } from '../components/Container'
import { PageLayout } from '../components/PageLayout'
import { isApiError, useAppState } from '../lib/app-state'
import { formatMoney, formatQuantity, pluralUnit, wholeNumber } from '../lib/format'
import { QuantityStepper } from '../components/QuantityStepper'
import { ReviewColumns, ReviewForm, ReviewSummary } from '../components/Reviews'
import { TierPrices } from '../components/TierPrices'
import { api } from '../lib/api'
import { mediaUrl } from '../lib/media'
import type { ApiProduct, ApiReview } from '../types/catalog'

export function ProductPage() {
  const { productId = '' } = useParams()
  const { user, loadProduct, loadOrders } = useAppState()
  const [product, setProduct] = useState<ApiProduct | null>(null)
  const [reviews, setReviews] = useState<ApiReview[]>([])
  const [orderCount, setOrderCount] = useState(0)
  const [quantity, setQuantity] = useState('10')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancel = false
    loadProduct(productId)
      .then((item) => {
        if (cancel) return
        setProduct(item)
        document.title = `${item.name} · CargoPrener`
      })
      .catch((reason) => {
        if (!cancel) setError(isApiError(reason) ? reason.message : 'Product not found')
      })
    api.productReviews(productId).then((items) => {
      if (!cancel) setReviews(items)
    }).catch(() => {
      if (!cancel) setReviews([])
    })
    loadOrders('open')
      .then((orders) => {
        if (!cancel) setOrderCount(orders.filter((order) => order.product.id === productId).length)
      })
      .catch(() => {
        if (!cancel) setOrderCount(0)
      })
    return () => {
      cancel = true
    }
  }, [loadOrders, loadProduct, productId])

  const count = wholeNumber(quantity)
  const minimum = product && product.priceTiers.length > 0 ? Math.min(...product.priceTiers.map((tier) => tier.minQty)) : null

  return (
    <PageLayout>
      <Container className="pt-5 pb-18 text-ink">
        <Link to="/catalog" className="inline-block py-2.5 text-base font-semibold text-accent-700">Back to catalog</Link>
        {error && <p role="alert" className="mt-6 text-danger">{error}</p>}
        {product && (
          <div className="mt-2 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-12">
            <div className="order-2 grid gap-6 lg:order-1">
              {product.imageUrl ? (
                <img src={mediaUrl(product.imageUrl)} alt={product.name} className="aspect-square w-full rounded-2xl object-cover" />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-ink-100 font-semibold text-muted lg:aspect-square">{product.category}</div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <div>
                  <Link to={`/suppliers/${product.supplier.id}`} className="font-bold text-accent-700">{product.supplier.name}</Link>
                  <p className="text-muted">{product.supplier.region}</p>
                </div>
                {product.supplier.isVerified && (
                  <p className="flex items-center gap-2 font-semibold text-accent-700">
                    <CircleCheck aria-hidden="true" className="size-5" />
                    Reviewed supplier
                  </p>
                )}
              </div>
            </div>

            <div className="order-1 grid min-w-0 gap-6 lg:order-2">
              <div>
                <p className="font-semibold text-accent-700">{product.category}</p>
                <h1 className="mt-1 font-serif text-4xl leading-[1.1] font-semibold tracking-tight text-balance break-words sm:text-[44px]">{product.name}</h1>
                <p className="mt-2 text-lg text-ink-soft">{product.description}</p>
                <a href="#reviews" className="mt-1.5 inline-flex items-center gap-2 py-2 font-semibold text-accent-700">
                  <span aria-hidden="true" className="text-lg text-rating">★</span>
                  {product.reviewCount > 0
                    ? `${product.rating.toFixed(1)} from ${product.reviewCount} ${product.reviewCount === 1 ? 'review' : 'reviews'}`
                    : 'No reviews yet'}
                </a>
              </div>

              <div className="grid gap-5 rounded-2xl bg-white p-4 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3.5">
                  <h2 className="text-lg font-bold">How many {pluralUnit(product.unit)} do you need?</h2>
                  <QuantityStepper id="quantity" label={`How many ${pluralUnit(product.unit)} you need`} unit={product.unit} value={quantity} onChange={setQuantity} />
                </div>
                <TierPrices tiers={product.priceTiers} quantity={count} unit={product.unit} retailPrice={product.retailPrice} />
                <p className="text-ink-soft">
                  Retail is {formatMoney(product.retailPrice)} per {product.unit}
                  {count !== null && `, or ${formatMoney(product.retailPrice * count)} for your quantity`}.
                  {minimum !== null && ` The wholesale price applies only if the pool reaches ${formatQuantity(minimum, product.unit)}.`}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button size="xl" className="flex-[1_1_200px]" to={`/orders/new?product=${product.id}${count === null ? '' : `&quantity=${count}`}`}>Create an order</Button>
                  <Button size="xl" variant="outline" className="flex-[1_1_160px]" to="/orders">See open orders</Button>
                </div>
                {orderCount > 0 && (
                  <p className="text-muted">
                    {orderCount} open {orderCount === 1 ? 'order is' : 'orders are'} already collecting this product.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
        {product && (
          <section id="reviews" className="mt-16 grid scroll-mt-20 items-start gap-8 border-t border-line pt-10 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-16">
            <div>
              <h2 className="mb-3 font-serif text-3xl font-semibold">Reviews</h2>
              {reviews.length > 0 ? <ReviewSummary rating={product.rating} reviews={reviews} /> : <p className="text-ink-soft">No reviews yet.</p>}
            </div>
            <div className="grid gap-6">
              {reviews.length > 0 && <ReviewColumns reviews={reviews} />}
              {user && user.supplierId !== product.supplier.id && (
                <div className="rounded-2xl bg-white p-5 sm:p-7">
                  <h3 className="font-serif text-2xl font-semibold">Write a review</h3>
                  <ReviewForm onSubmit={async (rating, body) => {
                    await api.writeProductReview(product.id, { rating, body })
                    setReviews(await api.productReviews(product.id))
                    setProduct(await loadProduct(product.id))
                  }} />
                </div>
              )}
            </div>
          </section>
        )}
      </Container>
    </PageLayout>
  )
}
