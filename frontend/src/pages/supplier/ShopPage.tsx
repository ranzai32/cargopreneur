import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { FormEvent } from 'react'
import { NavLink } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Container } from '../../components/Container'
import { PageLayout } from '../../components/PageLayout'
import { TextField } from '../../components/TextField'
import { CategoryField, TagsField } from '../../components/ProductFields'
import { api } from '../../lib/api'
import { ParticipantCard } from '../../components/ParticipantCard'
import { PriceLevels, draftsFrom, sortDrafts, tiersFrom, validateTiers } from '../../components/PriceLevels'
import type { TierDraft } from '../../components/PriceLevels'
import { mediaUrl } from '../../lib/media'
import { fieldErrorsOf, isApiError, runsShop, useAppState } from '../../lib/app-state'
import { cn, formatNumber } from '../../lib/format'
import type { ApiOrder, ApiProduct } from '../../types/catalog'
import { StatusBadge } from '../OrdersPage'

const links = [
  { to: '/supplier', label: 'Products' },
  { to: '/supplier/orders', label: 'Orders' },
  { to: '/supplier/disputes', label: 'Disputes' },
  { to: '/supplier/profile', label: 'Shop info' },
]

export function SupplierProductsPage() {
  return (
    <SupplierFrame title="Your catalog" lede="Add and edit the products buyers see under your supplier page.">
      <ProductDesk />
    </SupplierFrame>
  )
}

export function SupplierOrdersPage() {
  return (
    <SupplierFrame title="Your orders" lede="Ship a paid participation, then mark it delivered.">
      <OrderDesk />
    </SupplierFrame>
  )
}

export function SupplierFrame({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  const { user, ready } = useAppState()
  const supplier = runsShop(user)

  useEffect(() => {
    document.title = `${title} · CargoPrener`
  }, [title])

  return (
    <PageLayout>
      <Container className="pt-8 pb-18 text-[17px] leading-normal text-ink sm:pt-11">
        <h1 className="font-serif text-[40px] leading-[1.05] font-semibold tracking-[-0.02em] sm:text-5xl">{title}</h1>
        <p className="mt-2 max-w-[60ch] text-[19px] text-ink-soft">{lede}</p>
        {!ready && <p className="mt-8 text-ink-soft">Loading…</p>}
        {ready && !supplier && <p role="alert" className="mt-8 text-danger">You do not have access to this</p>}
        {ready && supplier && (
          <>
            <nav aria-label="Supplier" className="mt-8 flex flex-wrap gap-x-5 border-b border-line sm:gap-x-6.5">
              {[...links, { to: `/suppliers/${user?.supplierId}`, label: 'Public page' }, { to: '/account', label: 'My account' }].map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/supplier'}
                  className={({ isActive }) => cn(
                    '-mb-px border-b-3 py-3 font-semibold',
                    isActive ? 'border-accent-700 text-accent-700' : 'border-transparent text-muted hover:text-ink',
                  )}
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-8">{children}</div>
          </>
        )}
      </Container>
    </PageLayout>
  )
}

function ProductDesk() {
  const [products, setProducts] = useState<ApiProduct[] | null>(null)
  const [editing, setEditing] = useState<ApiProduct | null>(null)
  const [message, setMessage] = useState('')

  async function reload() {
    setProducts(await api.supplierProducts())
  }

  useEffect(() => {
    reload().catch((error) => setMessage(isApiError(error) ? error.message : 'Could not load products'))
  }, [])

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
      <ProductForm
        product={editing}
        onSaved={async (text) => {
          setEditing(null)
          setMessage(text)
          await reload()
        }}
      />
      <div>
        {message && <p role="status" className="mb-4 text-ink-soft">{message}</p>}
        {!products && !message && <p role="status" className="text-ink-soft">Loading products…</p>}
        {products?.length === 0 && <p className="text-ink-soft">No products yet. Add your first one with the form.</p>}
        <ul className="grid gap-4">
          {products?.map((product) => (
            <li key={product.id}>
              <article className="flex gap-4 rounded-2xl bg-white p-4">
                {product.imageUrl && <img src={mediaUrl(product.imageUrl)} alt="" className="size-20 shrink-0 rounded-md object-cover" />}
                <div className="min-w-0">
                  <h2 className="font-serif text-xl leading-tight font-semibold break-words">{product.name}</h2>
                  <p className="mt-1 text-muted">{product.category} · {product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'}</p>
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEditing(product)}>Edit</Button>
                    <Button size="sm" variant="ghost" onClick={() => void removeProduct(product, reload, setMessage)}>Delete</Button>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

async function removeProduct(product: ApiProduct, reload: () => Promise<void>, setMessage: (value: string) => void) {
  try {
    await api.deleteSupplierProduct(product.id)
    setMessage(`${product.name} was removed.`)
    await reload()
  } catch (error) {
    setMessage(isApiError(error) ? error.message : 'Could not delete the product')
  }
}

function ProductForm({ product, onSaved }: { product: ApiProduct | null; onSaved: (message: string) => Promise<void> }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [tags, setTags] = useState('')
  const [unit, setUnit] = useState('')
  const [retailPrice, setRetailPrice] = useState('')
  const [tiers, setTiers] = useState<TierDraft[]>(() => draftsFrom(undefined))
  const [imageUrl, setImageUrl] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formMessage, setFormMessage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    setName(product?.name ?? '')
    setDescription(product?.description ?? '')
    setCategory(product?.category ?? '')
    setTags(product?.tags.join(', ') ?? '')
    setUnit(product?.unit ?? '')
    setRetailPrice(product ? String(product.retailPrice) : '')
    setTiers(draftsFrom(product?.priceTiers))
    setImageUrl(product?.imageUrl ?? '')
    setErrors({})
    setFormMessage('')
  }, [product])

  async function handlePhoto(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setErrors((current) => ({ ...current, imageUrl: '' }))
    try {
      setImageUrl(await api.supplierUpload(file))
    } catch (error) {
      setErrors((current) => ({ ...current, imageUrl: isApiError(error) ? error.message : 'Photo could not be uploaded' }))
    } finally {
      setUploading(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setErrors({})
    setFormMessage('')
    const sorted = sortDrafts(tiers)
    setTiers(sorted)
    const tierErrors = validateTiers(sorted)
    if (Object.keys(tierErrors).length > 0) {
      setErrors(tierErrors)
      setFormMessage('Check the wholesale prices')
      return
    }
    setPending(true)
    const body = {
      supplierId: product?.supplier.id ?? '',
      name: name.trim(),
      description: description.trim(),
      category: category.trim(),
      tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      unit: unit.trim(),
      retailPrice: Number(retailPrice),
      imageUrl: imageUrl || undefined,
      priceTiers: tiersFrom(sorted),
    }
    try {
      if (product) await api.updateSupplierProduct(product.id, body)
      else await api.createSupplierProduct(body)
      await onSaved(product ? `${body.name} was updated.` : `${body.name} was added.`)
      if (!product) {
        setName('')
        setDescription('')
        setCategory('')
        setTags('')
        setUnit('')
        setRetailPrice('')
        setTiers(draftsFrom(undefined))
        setImageUrl('')
      }
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setFormMessage(isApiError(error) ? error.message : 'Could not save the product')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="self-start rounded-2xl bg-white p-5 sm:p-7">
      <h2 className="font-serif text-2xl font-semibold">{product ? 'Edit product' : 'New product'}</h2>
      <form className="mt-4 grid gap-4" onSubmit={handleSubmit}>
        {formMessage && <p role="alert" className="text-sm text-danger">{formMessage}</p>}
        <TextField id="sp-name" label="Name" value={name} error={errors.name} onChange={(event) => setName(event.target.value)} />
        <TextField id="sp-description" label="Description" value={description} error={errors.description} onChange={(event) => setDescription(event.target.value)} />
        <CategoryField id="sp-category" value={category} error={errors.category} onChange={setCategory} />
        <TagsField id="sp-tags" value={tags} error={errors.tags} onChange={setTags} />
        <TextField id="sp-unit" label="Unit" value={unit} error={errors.unit} onChange={(event) => setUnit(event.target.value)} />
        <TextField id="sp-retail" label="Retail price" type="number" min={0} step="0.01" value={retailPrice} error={errors.retailPrice} onChange={(event) => setRetailPrice(event.target.value)} />
        <PriceLevels id="sp-tiers" tiers={tiers} onChange={setTiers} errors={errors} unit={unit} retailPrice={retailPrice} />
        <label className="block text-sm font-semibold text-ink">
          Photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="mt-1.5 block w-full text-sm"
            onChange={(event) => void handlePhoto(event.target.files?.[0])}
          />
          <span className="mt-1 block text-xs font-normal text-muted">JPEG, PNG, or WebP, up to 5 MB.</span>
        </label>
        {uploading && <p className="text-sm text-ink-soft">Uploading photo…</p>}
        {errors.imageUrl && <p className="text-sm text-danger">{errors.imageUrl}</p>}
        {imageUrl && !uploading && (
          <div>
            <img src={mediaUrl(imageUrl)} alt="" className="aspect-[4/3] w-full rounded-md object-cover" />
            <button type="button" className="mt-2 text-sm font-semibold text-accent-700" onClick={() => setImageUrl('')}>Remove photo</button>
          </div>
        )}
        <Button type="submit" disabled={pending || uploading}>{pending ? 'Saving…' : product ? 'Save product' : 'Add product'}</Button>
      </form>
    </section>
  )
}

function OrderDesk() {
  const [orders, setOrders] = useState<ApiOrder[] | null>(null)
  const [message, setMessage] = useState('')
  const [updating, setUpdating] = useState('')

  async function reload() {
    setOrders(await api.supplierOrders())
  }

  useEffect(() => {
    reload().catch((error) => setMessage(isApiError(error) ? error.message : 'Could not load orders'))
  }, [])

  async function update(id: string, ship: boolean) {
    setUpdating(id)
    setMessage('')
    try {
      const updated = ship ? await api.supplierShip(id) : await api.supplierDeliver(id)
      setOrders((current) => (current ?? []).map((item) => (item.id === updated.id ? updated : item)))
    } catch (error) {
      setMessage(isApiError(error) ? error.message : 'Could not update the shipment')
    } finally {
      setUpdating('')
    }
  }

  return (
    <div>
      {message && <p role="alert" className="mb-4 text-danger">{message}</p>}
      {!orders && !message && <p role="status" className="text-ink-soft">Loading orders…</p>}
      {orders?.length === 0 && <p className="text-ink-soft">No orders yet. They appear here when buyers order your products.</p>}
      <ul className="grid gap-6">
        {orders?.map((order) => {
          const parts = order.participants ?? []
          const paidCount = parts.filter((part) => part.paymentStatus === 'paid').length
          // The server ships only once the whole pool has paid (order status "paid").
          const shippingOpen = order.status === 'paid' || order.status === 'completed'
          const waitingForPayment = order.status === 'confirmed' && parts.length > 0
          return (
            <li key={order.id}>
              <article className="rounded-2xl bg-white p-5 sm:p-7">
                <StatusBadge status={order.status} />
                <h2 className="mt-3 font-serif text-2xl leading-tight font-semibold break-words sm:text-[28px]">{order.product.name}</h2>
                <p className="mt-1 text-sm text-ink-soft">{formatNumber(order.collectedQty)} / {formatNumber(order.moq)} {order.product.unit}</p>
                {waitingForPayment && (
                  <p className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
                    {paidCount} of {parts.length} buyers paid. You can ship once everyone has paid.
                  </p>
                )}
                {order.status === 'open' && (
                  <p className="mt-3 rounded-md bg-ink-50 px-3 py-2 text-sm text-ink-soft">
                    Still collecting: the pool needs {formatNumber(Math.max(0, order.moq - order.collectedQty))} more {order.product.unit} before buyers pay.
                  </p>
                )}
                <ul className="mt-4 grid gap-3">
                  {parts.map((participant, index) => {
                    const paid = participant.paymentStatus === 'paid'
                    const canShip = shippingOpen && paid && participant.deliveryStatus === 'pending'
                    const canDeliver = shippingOpen && paid && participant.deliveryStatus === 'shipped'
                    const waiting = !shippingOpen && paid && participant.deliveryStatus === 'pending'
                    return (
                      <li key={participant.id}>
                        <ParticipantCard
                          participant={participant}
                          unit={order.product.unit}
                          index={index}
                          actions={
                            canShip ? (
                              <Button size="sm" disabled={updating !== ''} onClick={() => void update(participant.id, true)}>Mark as shipped</Button>
                            ) : canDeliver ? (
                              <Button size="sm" disabled={updating !== ''} onClick={() => void update(participant.id, false)}>Mark as delivered</Button>
                            ) : waiting ? (
                              <p className="text-sm text-muted">Paid. Ready to ship once every buyer in this order has paid.</p>
                            ) : null
                          }
                        />
                      </li>
                    )
                  })}
                </ul>
              </article>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
