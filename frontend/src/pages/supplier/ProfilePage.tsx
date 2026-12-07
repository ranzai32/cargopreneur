import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { TextField } from '../../components/TextField'
import { api } from '../../lib/api'
import { fieldErrorsOf, isApiError } from '../../lib/app-state'
import { SupplierFrame } from './ShopPage'

export function SupplierProfilePage() {
  return (
    <SupplierFrame
      title="Shop info"
      lede="How buyers reach you. Your contact details show on your public page and to every business in your orders."
    >
      <ProfileForm />
    </SupplierFrame>
  )
}

function ProfileForm() {
  const [loaded, setLoaded] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    api.supplierProfile()
      .then((supplier) => {
        setName(supplier.name)
        setDescription(supplier.description ?? '')
        setContactEmail(supplier.contactEmail ?? '')
        setContactPhone(supplier.contactPhone ?? '')
        setLoaded(true)
      })
      .catch((error) => setMessage(isApiError(error) ? error.message : 'Shop info could not be loaded'))
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setErrors({})
    setMessage('')
    try {
      const saved = await api.updateSupplierProfile({ description, contactEmail, contactPhone })
      setContactEmail(saved.contactEmail ?? '')
      setMessage('Saved. Buyers now see these details.')
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setMessage(isApiError(error) ? error.message : 'Could not save')
    } finally {
      setPending(false)
    }
  }

  if (!loaded) return <p className="text-ink-700">{message || 'Loading…'}</p>

  return (
    <Card className="max-w-xl p-5 sm:p-6">
      <h2 className="font-serif text-2xl text-ink-950">{name}</h2>
      <form className="mt-4 grid gap-4" onSubmit={handleSubmit} noValidate>
        <TextField id="shop-email" label="Contact email" type="email" value={contactEmail} error={errors.contactEmail} onChange={(event) => setContactEmail(event.target.value)} />
        <TextField id="shop-phone" label="Contact phone (optional)" type="tel" value={contactPhone} placeholder="+7 701 123 4567" error={errors.contactPhone} onChange={(event) => setContactPhone(event.target.value)} />
        <label className="block text-sm font-semibold text-ink-900" htmlFor="shop-description">
          About your shop
          <textarea
            id="shop-description"
            value={description}
            rows={4}
            className="mt-1.5 block w-full rounded-md border border-ink-300 bg-white px-3 py-2 text-base font-normal text-ink-900"
            onChange={(event) => setDescription(event.target.value)}
          />
          {errors.description && <span className="mt-1 block text-sm font-normal text-danger">{errors.description}</span>}
        </label>
        <p className="text-xs text-ink-600">If you leave the email empty, buyers see the email you log in with.</p>
        {message && <p role="status" className="text-sm text-ink-800">{message}</p>}
        <Button type="submit" className="w-fit" disabled={pending}>{pending ? 'Saving…' : 'Save shop info'}</Button>
      </form>
    </Card>
  )
}
