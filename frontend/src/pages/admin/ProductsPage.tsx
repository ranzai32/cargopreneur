import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { SelectField, TextField } from '../../components/TextField'
import { CategoryField, TagsField } from '../../components/ProductFields'
import { fieldErrorsOf, isApiError, useAppState } from '../../lib/app-state'
import { api } from '../../lib/api'
import { mediaUrl } from '../../lib/media'
import type { ApiSupplier } from '../../types/catalog'
import { AdminFrame } from './AdminFrame'


import { PriceLevels, draftsFrom, sortDrafts, tiersFrom, validateTiers } from '../../components/PriceLevels'
import type { TierDraft } from '../../components/PriceLevels'

export function AdminProductsPage() {
  return (
    <AdminFrame
      title="Products"
      lede="Add a product for a supplier, with the wholesale tiers buyers see in the catalog."
    >
      <ProductManager />
    </AdminFrame>
  )
}

function ProductManager() {
  const { loadAdminSuppliers, createProduct } = useAppState()
  const [suppliers, setSuppliers] = useState<ApiSupplier[]>([])
  const [supplierId, setSupplierId] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [tags, setTags] = useState('')
  const [unit, setUnit] = useState('')
  const [retailPrice, setRetailPrice] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [tiers, setTiers] = useState<TierDraft[]>(() => draftsFrom(undefined))
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState(false)
  const [pending, setPending] = useState(false)
  const [blocked, setBlocked] = useState('')

  useEffect(() => {
    let cancel = false
    loadAdminSuppliers()
      .then((items) => {
        if (cancel) return
        setSuppliers(items)
        setSupplierId((current) => current || items[0]?.id || '')
      })
      .catch((error) => {
        if (cancel) return
        if (isApiError(error) && (error.status === 401 || error.status === 403)) {
          setBlocked(error.status === 403 ? 'You do not have access to this' : error.message)
          return
        }
        setProblem(true)
        setMessage(isApiError(error) ? error.message : 'Suppliers could not be loaded')
      })
    return () => {
      cancel = true
    }
  }, [loadAdminSuppliers])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!supplierId) nextErrors.supplierId = 'Choose a supplier'
    if (!name.trim()) nextErrors.name = 'Name is required'
    if (!category.trim()) nextErrors.category = 'Category is required'
    if (!unit.trim()) nextErrors.unit = 'Unit is required'
    if (retailPrice.trim() === '' || Number.isNaN(Number(retailPrice)) || Number(retailPrice) < 0) {
      nextErrors.retailPrice = 'Enter a retail price of 0 or more'
    }
    const sorted = sortDrafts(tiers)
    setTiers(sorted)
    Object.assign(nextErrors, validateTiers(sorted))
    setFieldErrors(nextErrors)
    setProblem(false)
    setMessage('')
    if (Object.keys(nextErrors).length > 0) return
    setPending(true)
    try {
      const imageUrl = photo ? await api.uploadPhoto(photo) : undefined
      const created = await createProduct({
        supplierId,
        name: name.trim(),
        description: description.trim(),
        category: category.trim(),
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        unit: unit.trim(),
        retailPrice: Number(retailPrice),
        imageUrl,
        priceTiers: tiersFrom(sorted),
      })
      setName('')
      setDescription('')
      setCategory('')
      setTags('')
      setUnit('')
      setRetailPrice('')
      setPhoto(null)
      setPreview('')
      setTiers(draftsFrom(undefined))
      setProblem(false)
      setMessage(`${created.name} was added.`)
    } catch (error) {
      if (isApiError(error) && (error.status === 401 || error.status === 403)) {
        setBlocked(error.status === 403 ? 'You do not have access to this' : error.message)
        return
      }
      setFieldErrors(fieldErrorsOf(error))
      setProblem(true)
      setMessage(isApiError(error) ? error.message : 'Could not add the product')
    } finally {
      setPending(false)
    }
  }

  if (blocked) {
    return <p role="alert" className="text-danger">{blocked}</p>
  }

  return (
    <Card className="max-w-2xl p-6">
      <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
        {message && (
          <p role={problem ? 'alert' : 'status'} className={problem ? 'text-sm text-danger' : 'text-sm text-ink-800'}>
            {message}
          </p>
        )}
        <SelectField id="product-supplier" label="Supplier" value={supplierId} error={fieldErrors.supplierId} onChange={(event) => setSupplierId(event.target.value)}>
          {suppliers.length === 0 && <option value="">No suppliers yet</option>}
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.name}{supplier.isVerified ? '' : ' (not verified)'}
            </option>
          ))}
        </SelectField>
        <label className="block" htmlFor="product-photo">
          <span className="text-sm font-semibold text-ink-900">Photo</span>
          <input
            id="product-photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="mt-1.5 block w-full text-sm text-ink-800"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null
              setPhoto(file)
              setPreview(file ? URL.createObjectURL(file) : '')
            }}
          />
          {fieldErrors.imageUrl && <span className="mt-1 block text-sm text-danger">{fieldErrors.imageUrl}</span>}
          {preview && <img src={mediaUrl(preview)} alt="" className="mt-3 aspect-[4/3] w-full rounded-md object-cover" />}
        </label>
        <TextField id="product-name" label="Name" value={name} error={fieldErrors.name} onChange={(event) => setName(event.target.value)} />
        <TextField id="product-description" label="Description" value={description} error={fieldErrors.description} onChange={(event) => setDescription(event.target.value)} />
        <CategoryField id="product-category" value={category} error={fieldErrors.category} onChange={setCategory} />
        <TagsField id="product-tags" value={tags} error={fieldErrors.tags} onChange={setTags} />
        <TextField id="product-unit" label="Unit" value={unit} placeholder="carton" error={fieldErrors.unit} onChange={(event) => setUnit(event.target.value)} />
        <TextField id="product-retail" label="Retail price" type="number" min={0} step="0.01" value={retailPrice} error={fieldErrors.retailPrice} onChange={(event) => setRetailPrice(event.target.value)} />
        <PriceLevels id="product-tiers" tiers={tiers} onChange={setTiers} errors={fieldErrors} unit={unit} retailPrice={retailPrice} />
        <Button type="submit" disabled={pending}>{pending ? 'Adding…' : 'Add product'}</Button>
      </form>
    </Card>
  )
}
