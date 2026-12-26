import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { Container } from '../components/Container'
import { PageLayout } from '../components/PageLayout'
import { PoolGrid } from '../components/PoolGrid'
import { QuantityStepper } from '../components/QuantityStepper'
import { TierCosts } from '../components/TierPrices'
import { fieldErrorsOf, isApiError, useAppState } from '../lib/app-state'
import { cn, formatDay, formatQuantity, pluralUnit, wholeNumber } from '../lib/format'
import { mediaUrl } from '../lib/media'
import type { ApiProduct, ProductPage } from '../types/catalog'

export function CreateOrderPage() {
  const { user, loadProducts, createOrder } = useAppState()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const requestedProduct = params.get('product') ?? ''
  const [products, setProducts] = useState<ApiProduct[]>([])
  const [supplierId, setSupplierId] = useState('')
  const [productId, setProductId] = useState(requestedProduct)
  const [deadline, setDeadline] = useState(() => daysFromNow(14))
  const [deadlines] = useState(deadlineChoices)
  const [quantity, setQuantity] = useState(() => String(wholeNumber(params.get('quantity') ?? '') ?? 10))
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)

  useEffect(() => {
    document.title = 'Create an order · CargoPrener'
    let cancel = false
    loadCatalog(loadProducts)
      .then((items) => {
        if (cancel) return
        const requested = items.find((item) => item.id === requestedProduct)
        const nextSupplier = requested?.supplier.id ?? suppliersFrom(items)[0]?.id ?? ''
        const nextProduct = requested?.id ?? productsForSupplier(items, nextSupplier)[0]?.id ?? ''
        setProducts(items)
        setSupplierId(nextSupplier)
        setProductId(nextProduct)
      })
      .catch(() => {
        if (!cancel) setMessage('The catalog could not be loaded')
      })
    return () => {
      cancel = true
    }
  }, [loadProducts, requestedProduct])

  const suppliers = useMemo(() => suppliersFrom(products), [products])
  const supplierProducts = useMemo(
    () => productsForSupplier(products, supplierId),
    [products, supplierId],
  )
  const selected = supplierProducts.find((item) => item.id === productId)
  const supplierMinimum = selected ? supplierMinimumOf(selected) : null

  function handleSupplierChange(nextSupplierId: string) {
    const nextProducts = productsForSupplier(products, nextSupplierId)
    setSupplierId(nextSupplierId)
    setProductId(nextProducts[0]?.id ?? '')
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!supplierId) nextErrors.supplierId = 'Choose a supplier'
    if (!supplierProducts.some((item) => item.id === productId)) {
      nextErrors.productId = 'Choose a product from this supplier'
    }
    if (!deadline) nextErrors.deadline = 'Choose a deadline'
    if (wholeNumber(quantity) === null) nextErrors.quantity = 'Enter a whole number of at least 1'
    setFieldErrors(nextErrors)
    setMessage('')
    if (Object.keys(nextErrors).length > 0) return
    setPending(true)
    try {
      const created = await createOrder({
        productId,
        deadline,
        quantity: Number(quantity),
      })
      navigate(`/orders/${created.id}`)
    } catch (error) {
      setFieldErrors(fieldErrorsOf(error))
      setMessage(isApiError(error) ? error.message : 'Could not create the order')
    } finally {
      setPending(false)
    }
  }

  const count = wholeNumber(quantity)
  const left = supplierMinimum === null || count === null ? null : Math.max(0, supplierMinimum - count)

  return (
    <PageLayout>
      <Container className="pt-11 pb-18 text-ink">
        <h1 className="font-serif text-4xl leading-[1.1] font-semibold tracking-tight sm:text-[44px]">Start a pooled order</h1>
        <p className="mt-2 max-w-[60ch] text-lg text-ink-soft">Choose a product, add your quantity, and other businesses can join until the pool reaches its minimum or the deadline passes.</p>
        {!user ? (
          <div className="mt-9 max-w-xl rounded-2xl bg-white p-7">
            <p>Sign in before you start an order.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => navigate('/login', { state: { from: `/orders/new${location.search}` } })}>Log in</Button>
              <Button size="lg" to="/register" variant="outline">Create an account</Button>
            </div>
          </div>
        ) : (
          <div className="mt-9 grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12">
            <form id="create-order" className="grid min-w-0 gap-10" onSubmit={handleSubmit} noValidate>
              <fieldset className="min-w-0">
                <legend className="font-serif text-2xl font-semibold">What are you ordering?</legend>
                <label htmlFor="supplier" className="mt-3.5 mb-1.5 block font-semibold">Supplier</label>
                <select id="supplier" value={supplierId} onChange={(event) => handleSupplierChange(event.target.value)} className={fieldClass(fieldErrors.supplierId)}>
                  {suppliers.length === 0 && <option value="">No suppliers yet</option>}
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>{supplier.name}, {supplier.region}</option>
                  ))}
                </select>
                <FieldError text={fieldErrors.supplierId} />
                <p id="product-label" className="mt-5 mb-2 font-semibold">Product</p>
                {supplierProducts.length === 0 && <p className="text-muted">No products for this supplier.</p>}
                <div role="group" aria-labelledby="product-label" className="grid gap-4 sm:grid-cols-2">
                  {supplierProducts.map((item) => {
                    const minimum = supplierMinimumOf(item)
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={item.id === productId}
                        onClick={() => setProductId(item.id)}
                        className={cn('flex cursor-pointer flex-col overflow-hidden rounded-[14px] bg-white text-left leading-snug', choiceRing(item.id === productId))}
                      >
                        {item.imageUrl ? (
                          <img src={mediaUrl(item.imageUrl)} alt="" className="aspect-[4/3] w-full object-cover" />
                        ) : (
                          <span aria-hidden="true" className="flex aspect-[4/3] w-full items-center justify-center bg-ink-100 text-muted">{item.category}</span>
                        )}
                        <span className="block px-4 pt-3.5 pb-4">
                          <span className="block font-bold break-words">{item.name}</span>
                          <span className="text-muted">{minimum === null ? 'No wholesale price yet' : `Pool minimum ${formatQuantity(minimum, item.unit)}`}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
                <FieldError text={fieldErrors.productId} />
              </fieldset>

              <fieldset className="min-w-0">
                <legend className="font-serif text-2xl font-semibold">How much do you need?</legend>
                <div className="mt-3.5 flex flex-wrap items-center gap-4">
                  <QuantityStepper id="quantity" label="Your quantity" unit={selected?.unit ?? 'unit'} value={quantity} error={fieldErrors.quantity} onChange={setQuantity} />
                  <span className="text-ink-soft">{selected ? `${count === 1 ? selected.unit : pluralUnit(selected.unit)}, just for your business` : 'Just for your business'}</span>
                </div>
              </fieldset>

              <fieldset className="min-w-0">
                <legend className="font-serif text-2xl font-semibold">When should the pool close?</legend>
                <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
                  {deadlines.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      aria-pressed={deadline === item.date}
                      onClick={() => setDeadline(item.date)}
                      className={cn('cursor-pointer rounded-[10px] bg-white px-4 py-3 text-left leading-snug', choiceRing(deadline === item.date))}
                    >
                      <span className="block font-bold">{item.label}</span>
                      <span className="text-muted">{formatDay(item.date)}</span>
                    </button>
                  ))}
                </div>
                <label htmlFor="deadline" className="mt-4 mb-1.5 block font-semibold">Or pick a date</label>
                <input id="deadline" type="date" min={localDate(new Date())} value={deadline} onChange={(event) => setDeadline(event.target.value)} className={cn(fieldClass(fieldErrors.deadline), 'max-w-56')} />
                <FieldError text={fieldErrors.deadline} />
              </fieldset>
            </form>

            <aside className="on-brand grid min-w-0 gap-6 rounded-[20px] bg-accent-700 p-5 text-white sm:p-8 lg:sticky lg:top-24">
              {selected && supplierMinimum !== null ? (
                <>
                  <div>
                    <h2 className="font-serif text-[28px] leading-tight font-semibold text-balance">
                      {count === null ? 'Enter your quantity' : left === 0 ? `Your ${formatQuantity(count, selected.unit)} ${count === 1 ? 'reaches' : 'reach'} the minimum` : `Your ${formatQuantity(count, selected.unit)} ${count === 1 ? 'starts' : 'start'} the pool`}
                    </h2>
                    <p className="mt-1.5 text-on-brand-soft">
                      {left === null
                        ? `The supplier's minimum is ${formatQuantity(supplierMinimum, selected.unit)}.`
                        : left === 0
                          ? 'The order is confirmed right away, so other businesses cannot join it. You can go straight to checkout.'
                          : `Other businesses need to add ${formatQuantity(left, selected.unit)}${deadline ? ` by ${formatDay(deadline)}` : ''} to confirm the order.`}
                    </p>
                  </div>
                  <PoolGrid mine={count ?? 0} minimum={supplierMinimum} tiers={selected.priceTiers} unit={selected.unit} />
                  <div>
                    <h3 className="mb-1 text-lg font-bold">Your cost at each pool size</h3>
                    <TierCosts tiers={selected.priceTiers} quantity={count} unit={selected.unit} onBrand />
                  </div>
                </>
              ) : (
                <h2 className="font-serif text-[28px] leading-tight font-semibold">Choose a product</h2>
              )}
              <div>
                {message && <p role="alert" className="mb-3 rounded-[10px] bg-white px-4 py-3 text-danger">{message}</p>}
                <Button type="submit" form="create-order" size="xl" variant="onBrand" className="w-full" disabled={pending}>{pending ? 'Creating…' : 'Create order'}</Button>
                <p className="mt-3 text-on-brand-soft">Nothing is charged now. You add a delivery address and see the total at checkout, once the pool reaches its minimum. You can edit your quantity until someone in the order pays.</p>
              </div>
            </aside>
          </div>
        )}
      </Container>
    </PageLayout>
  )
}

function FieldError({ text }: { text?: string }) {
  return text ? <p role="alert" className="mt-1.5 text-base text-danger">{text}</p> : null
}

function fieldClass(error?: string) {
  return cn('h-13 w-full rounded-[10px] border bg-white px-3.5 text-ink', error ? 'border-danger' : 'border-control-line')
}

function choiceRing(on: boolean) {
  return on ? 'ring-3 ring-accent-700' : 'ring-1 ring-line hover:ring-control-line'
}

function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function daysFromNow(days: number) {
  const now = new Date()
  return localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days))
}

/** The same day next month, or that month's last day when it is shorter. */
function monthFromNow() {
  const now = new Date()
  const last = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate()
  return localDate(new Date(now.getFullYear(), now.getMonth() + 1, Math.min(now.getDate(), last)))
}

function deadlineChoices() {
  return [
    { label: '1 week', date: daysFromNow(7) },
    { label: '2 weeks', date: daysFromNow(14) },
    { label: '1 month', date: monthFromNow() },
  ]
}

async function loadCatalog(loadProducts: (filters: { page: number; pageSize: number; sort: 'name' }) => Promise<ProductPage>) {
  const pageSize = 50
  const first = await loadProducts({ page: 1, pageSize, sort: 'name' })
  const items = [...first.items]
  const pages = Math.max(1, Math.ceil(first.total / first.pageSize))
  for (let page = 2; page <= pages; page += 1) {
    const next = await loadProducts({ page, pageSize, sort: 'name' })
    items.push(...next.items)
  }
  return items
}

function supplierMinimumOf(product: ApiProduct) {
  if (product.priceTiers.length === 0) return null
  return Math.min(...product.priceTiers.map((tier) => tier.minQty))
}

function suppliersFrom(products: ApiProduct[]) {
  const seen = new Map<string, ApiProduct['supplier']>()
  for (const product of products) seen.set(product.supplier.id, product.supplier)
  return [...seen.values()].sort((left, right) => left.name.localeCompare(right.name))
}

function productsForSupplier(products: ApiProduct[], supplierId: string) {
  return products
    .filter((product) => product.supplier.id === supplierId)
    .sort((left, right) => left.name.localeCompare(right.name))
}
