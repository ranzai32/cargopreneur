import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AddressBook } from '../components/AddressBook'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Container } from '../components/Container'
import { PageHeader } from '../components/PageHeader'
import { PageLayout } from '../components/PageLayout'
import { PasswordForm } from '../components/PasswordForm'
import { RegionField } from '../components/RegionField'
import { TextField } from '../components/TextField'
import { api } from '../lib/api'
import type { ProfileInput } from '../lib/api'
import { fieldErrorsOf, isApiError, runsShop, useAppState } from '../lib/app-state'
import { formatNumber } from '../lib/format'
import { myOrderState, needsYou, useMyOrders } from '../lib/my-orders'
import type { ApiOrder, ApiUser } from '../types/catalog'

export function AccountPage() {
  const { user, ready, logout } = useAppState()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    document.title = 'My account · CargoPrener'
  }, [])

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  return (
    <PageLayout>
      <Container className="py-section">
        <PageHeader title="My account" lede="Your business profile, delivery addresses and password." />
        {!ready && <p className="mt-8 text-ink-700">Loading…</p>}
        {ready && !user && (
          <Card className="mt-8 max-w-xl p-6">
            <p className="text-ink-800">Sign in to see your account.</p>
            <div className="mt-4 flex gap-3">
              <Button to="/login">Log in</Button>
              <Button to="/register" variant="secondary">Create an account</Button>
            </div>
          </Card>
        )}
        {ready && user && (
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <Card className="self-start p-6">
              {editing ? (
                <ProfileForm user={user} onDone={() => setEditing(false)} />
              ) : (
                <>
                  <div className="flex items-center gap-4">
                    <span aria-hidden="true" className="inline-flex size-14 items-center justify-center rounded-full bg-accent-100 font-serif text-xl text-accent-800">
                      {initials(user.businessName)}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-serif text-2xl text-ink-950">{user.businessName}</h2>
                      <p className="truncate text-sm text-ink-700">{user.email}</p>
                    </div>
                  </div>
                  {user.description
                    ? <p className="mt-5 whitespace-pre-line break-words text-ink-800">{user.description}</p>
                    : <p className="mt-5 text-sm text-ink-700">Tell other businesses what you do. Add a short description in Edit profile.</p>}
                  <dl className="mt-6 grid gap-3 text-sm">
                    <ProfileRow label="Contact name" value={user.contactName} />
                    <ProfileRow label="Phone" value={user.phone || 'Not added'} />
                    <ProfileRow label="Region" value={user.region} />
                    <ProfileRow label="Member since" value={new Date(user.createdAt).toLocaleDateString('en-US', { dateStyle: 'medium' })} />
                  </dl>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Button onClick={() => setEditing(true)}>Edit profile</Button>
                    <Button variant="secondary" onClick={() => void handleLogout()}>Log out</Button>
                  </div>
                </>
              )}
            </Card>
            {runsShop(user) ? <ShopOrders /> : <MyOrders />}
            <AddressBook userId={user.id} />
            <PasswordForm />
          </div>
        )}
      </Container>
    </PageLayout>
  )
}

function MyOrders() {
  const { orders: myOrders } = useMyOrders()
  const orders = myOrders ?? []
  const active = orders.filter((item) => myOrderState(item).group !== 'finished').length

  return (
    <Card className="self-start p-6">
      <h2 className="font-serif text-2xl text-ink-950">My orders</h2>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Joined" value={orders.length} />
        <Stat label="Active" value={active} />
        <Stat label="Waiting for you" value={needsYou(orders)} />
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button to="/my-orders">Go to my orders</Button>
        <Button to="/my-orders#finished-heading" variant="secondary">Order history</Button>
      </div>
    </Card>
  )
}

function ShopOrders() {
  const { orders: joined } = useMyOrders()
  const [orders, setOrders] = useState<ApiOrder[]>([])
  const [message, setMessage] = useState('')

  useEffect(() => {
    api.supplierOrders()
      .then(setOrders)
      .catch((error) => setMessage(isApiError(error) ? error.message : 'Orders could not be loaded'))
  }, [])

  const active = orders.filter((order) => order.status !== 'completed' && order.status !== 'cancelled').length
  const toShip = orders.filter((order) => (
    order.status === 'paid' && order.participants.some((part) => part.deliveryStatus === 'pending')
  )).length

  return (
    <Card className="self-start p-6">
      <h2 className="font-serif text-2xl text-ink-950">Shop orders</h2>
      {message && <p role="alert" className="mt-4 text-sm text-danger">{message}</p>}
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="All" value={orders.length} />
        <Stat label="Active" value={active} />
        <Stat label="Ready to ship" value={toShip} />
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button to="/supplier/orders">Go to shop orders</Button>
        {(joined?.length ?? 0) > 0 && <Button to="/my-orders" variant="secondary">Orders I joined</Button>}
      </div>
    </Card>
  )
}

function ProfileForm({ user, onDone }: { user: ApiUser; onDone: () => void }) {
  const { updateProfile } = useAppState()
  const [form, setForm] = useState<ProfileInput>({
    businessName: user.businessName,
    contactName: user.contactName,
    email: user.email,
    region: user.region,
    description: user.description ?? '',
    phone: user.phone ?? '',
  })
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)

  function update(key: keyof ProfileInput, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!form.businessName.trim()) nextErrors.businessName = 'Business name is required'
    if (!form.contactName.trim()) nextErrors.contactName = 'Contact name is required'
    if (!form.email.trim()) nextErrors.email = 'Email is required'
    if (!form.region.trim()) nextErrors.region = 'Choose a city from the list'
    setFieldErrors(nextErrors)
    setMessage('')
    if (Object.keys(nextErrors).length > 0) return
    setPending(true)
    try {
      await updateProfile(form)
      onDone()
    } catch (error) {
      setFieldErrors(fieldErrorsOf(error))
      setMessage(isApiError(error) ? error.message : 'Profile could not be saved')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
      <h2 className="font-serif text-2xl text-ink-950">Edit profile</h2>
      {message && <p role="alert" className="text-sm text-danger">{message}</p>}
      <TextField id="businessName" label="Business name" autoComplete="organization" value={form.businessName} error={fieldErrors.businessName} onChange={(event) => update('businessName', event.target.value)} />
      <TextField id="contactName" label="Contact name" autoComplete="name" value={form.contactName} error={fieldErrors.contactName} onChange={(event) => update('contactName', event.target.value)} />
      <TextField id="email" label="Email" type="email" autoComplete="email" value={form.email} error={fieldErrors.email} onChange={(event) => update('email', event.target.value)} />
      <RegionField id="region" label="City and region" value={form.region} error={fieldErrors.region} onChange={(value) => update('region', value)} />
      <TextField id="phone" label="Phone or WhatsApp (optional)" type="tel" autoComplete="tel" placeholder="+7 701 123 4567" value={form.phone} error={fieldErrors.phone} onChange={(event) => update('phone', event.target.value)} />
      <label className="block" htmlFor="description">
        <span className="text-sm font-semibold text-ink-900">About your business (optional)</span>
        <textarea
          id="description"
          rows={4}
          maxLength={500}
          value={form.description}
          placeholder="What you do and what you usually buy"
          aria-invalid={Boolean(fieldErrors.description)}
          aria-describedby="description-note"
          className="mt-1.5 block w-full rounded-md border border-ink-300 bg-white px-3 py-2 text-base text-ink-900"
          onChange={(event) => update('description', event.target.value)}
        />
        <span id="description-note" className={fieldErrors.description ? 'mt-1 block text-sm text-danger' : 'mt-1 block text-xs text-ink-600'}>
          {fieldErrors.description || `${form.description?.length ?? 0} / 500`}
        </span>
      </label>
      <p className="text-sm text-ink-700">Your phone and description are shown only to businesses in the same order, its supplier and CargoPrener admins.</p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
        <Button variant="secondary" onClick={onDone} disabled={pending}>Cancel</Button>
      </div>
    </form>
  )
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-700">{label}</dt>
      <dd className="text-right font-semibold text-ink-900">{value}</dd>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-ink-50 p-3">
      <dt className="text-sm text-ink-700">{label}</dt>
      <dd className="mt-1 font-serif text-3xl tabular-nums text-ink-950">{formatNumber(value)}</dd>
    </div>
  )
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}
