import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { RegionField } from '../../components/RegionField'
import { TextField } from '../../components/TextField'
import { api, exampleMode } from '../../lib/api'
import { fieldErrorsOf, isApiError, useAppState } from '../../lib/app-state'
import { formatNumber } from '../../lib/format'
import type { ApiSupplier, SupplierLogin } from '../../types/catalog'
import { AdminFrame } from './AdminFrame'

const empty = { name: '', description: '', region: '', loginEmail: '' }

export function AdminSuppliersPage() {
  return (
    <AdminFrame
      title="Suppliers"
      lede="Add a supplier and choose which accounts can run its shop. New suppliers stay out of the public catalog until you verify them."
    >
      <SupplierManager />
    </AdminFrame>
  )
}

function SupplierManager() {
  const { loadAdminSuppliers, createSupplier, verifySupplier } = useAppState()
  const [suppliers, setSuppliers] = useState<ApiSupplier[]>([])
  const [loaded, setLoaded] = useState(false)
  const [form, setForm] = useState(empty)
  // Remounts the region field when the form is cleared, since it keeps its own text.
  const [formKey, setFormKey] = useState(0)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState(false)
  const [pending, setPending] = useState(false)
  const [verifying, setVerifying] = useState('')
  const [blocked, setBlocked] = useState('')
  const [logins, setLogins] = useState<SupplierLogin[]>([])

  useEffect(() => {
    let cancel = false
    loadAdminSuppliers()
      .then((items) => {
        if (!cancel) {
          setSuppliers(items)
          setLoaded(true)
        }
      })
      .catch((error) => {
        if (cancel) return
        if (isApiError(error) && (error.status === 401 || error.status === 403)) {
          setBlocked(error.status === 403 ? 'You do not have access to this' : error.message)
          return
        }
        setProblem(true)
        setMessage(isApiError(error) ? error.message : 'Suppliers could not be loaded')
        setLoaded(true)
      })
    if (!exampleMode) {
      api.supplierLogins().then((items) => { if (!cancel) setLogins(items) }).catch(() => undefined)
    }
    return () => {
      cancel = true
    }
  }, [loadAdminSuppliers])

  function update(key: keyof typeof empty, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!form.name.trim()) nextErrors.name = 'Name is required'
    if (!form.region.trim()) nextErrors.region = 'Choose a city from the list'
    setFieldErrors(nextErrors)
    setProblem(false)
    setMessage('')
    if (Object.keys(nextErrors).length > 0) return
    setPending(true)
    try {
      const created = await createSupplier({
        name: form.name.trim(),
        description: form.description.trim(),
        region: form.region.trim(),
      })
      setSuppliers((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name)))
      setForm(empty)
      setFormKey((current) => current + 1)
      setProblem(false)
      setMessage('Supplier added.')
      const email = form.loginEmail.trim()
      if (email) {
        try {
          const login = await api.assignSupplierLogin(created.id, email)
          setLogins((current) => [...current, login])
          setMessage(`Supplier added. ${login.email} can now run its shop under My shop.`)
        } catch (error) {
          setProblem(true)
          setMessage(`Supplier added, but the login was not linked: ${isApiError(error) ? error.message : 'unknown error'} You can add it on the supplier's card.`)
        }
      }
    } catch (error) {
      if (isApiError(error) && (error.status === 401 || error.status === 403)) {
        setBlocked(error.status === 403 ? 'You do not have access to this' : error.message)
        return
      }
      setFieldErrors(fieldErrorsOf(error))
      setProblem(true)
      setMessage(isApiError(error) ? error.message : 'Could not add the supplier')
    } finally {
      setPending(false)
    }
  }

  async function handleVerify(id: string) {
    setVerifying(id)
    setProblem(false)
    setMessage('')
    try {
      const verified = await verifySupplier(id)
      setSuppliers((current) => current.map((item) => (item.id === id ? verified : item)))
      setProblem(false)
      setMessage('Supplier verified.')
    } catch (error) {
      if (isApiError(error) && (error.status === 401 || error.status === 403)) {
        setBlocked(error.status === 403 ? 'You do not have access to this' : error.message)
        return
      }
      setProblem(true)
      setMessage(isApiError(error) ? error.message : 'Could not verify the supplier')
    } finally {
      setVerifying('')
    }
  }

  if (blocked) {
    return <p role="alert" className="text-danger">{blocked}</p>
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_1fr] lg:items-start">
      <Card className="p-6">
        <h2 className="font-serif text-2xl text-ink-950">Add a supplier</h2>
        <form className="mt-4 grid gap-4" onSubmit={handleSubmit} noValidate>
          {message && (
            <p role={problem ? 'alert' : 'status'} className={problem ? 'text-sm text-danger' : 'text-sm text-ink-800'}>
              {message}
            </p>
          )}
          <TextField id="supplier-name" label="Name" value={form.name} error={fieldErrors.name} onChange={(event) => update('name', event.target.value)} />
          <TextField id="supplier-description" label="Description" value={form.description} error={fieldErrors.description} onChange={(event) => update('description', event.target.value)} />
          <RegionField key={formKey} id="supplier-region" label="City and region" value={form.region} error={fieldErrors.region} onChange={(value) => update('region', value)} />
          <div>
            <TextField id="supplier-login" label="Login email (optional)" type="email" value={form.loginEmail} onChange={(event) => update('loginEmail', event.target.value)} />
            <p className="mt-1 text-xs text-ink-600">The email of an account that already signed up. It becomes this supplier's login.</p>
          </div>
          <Button type="submit" disabled={pending}>{pending ? 'Adding…' : 'Add supplier'}</Button>
        </form>
      </Card>
      <div>
        {!loaded && <p className="text-ink-700">Loading suppliers…</p>}
        {loaded && suppliers.length === 0 && !message && <p className="text-ink-700">No suppliers yet.</p>}
        <ul className="grid gap-4">
          {suppliers.map((supplier) => {
            const count = supplier.productCount ?? 0
            const countLabel = count === 1 ? '1 product' : `${formatNumber(count)} products`
            return (
              <li key={supplier.id}>
                <Card className="p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={supplier.isVerified ? 'success' : 'warning'}>
                      {supplier.isVerified ? 'Verified' : 'Not verified'}
                    </Badge>
                    <span className="text-sm text-ink-700">{countLabel}</span>
                  </div>
                  <h3 className="mt-3 font-serif text-2xl text-ink-950">{supplier.name}</h3>
                  <p className="mt-1 text-sm text-ink-700">{supplier.region}</p>
                  {supplier.description && <p className="mt-3 text-sm text-ink-800">{supplier.description}</p>}
                  <LoginManager
                    supplierId={supplier.id}
                    logins={logins.filter((item) => item.supplierId === supplier.id)}
                    onAdded={(login) => setLogins((current) => [...current.filter((item) => item.userId !== login.userId), login])}
                    onRemoved={(userId) => setLogins((current) => current.filter((item) => item.userId !== userId))}
                  />
                  {!supplier.isVerified && (
                    <div className="mt-4">
                      <Button size="sm" variant="secondary" disabled={verifying === supplier.id} onClick={() => void handleVerify(supplier.id)}>
                        {verifying === supplier.id ? 'Verifying…' : 'Verify'}
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

/** Accounts that can sign in and run this supplier's shop. */
function LoginManager({
  supplierId,
  logins,
  onAdded,
  onRemoved,
}: {
  supplierId: string
  logins: SupplierLogin[]
  onAdded: (login: SupplierLogin) => void
  onRemoved: (userId: string) => void
}) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(false)
  const [adding, setAdding] = useState(false)

  if (exampleMode) return null
  const showForm = logins.length === 0 || adding

  async function handleAdd(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNote('')
    setPending(true)
    try {
      const login = await api.assignSupplierLogin(supplierId, email)
      onAdded(login)
      setEmail('')
      setAdding(false)
      setNote(`${login.email} can now run this shop. They see My shop after refreshing the page.`)
    } catch (reason) {
      setError(fieldErrorsOf(reason).email ?? (isApiError(reason) ? reason.message : 'Could not add the login'))
    } finally {
      setPending(false)
    }
  }

  async function handleRemove(login: SupplierLogin) {
    if (!window.confirm(`Remove ${login.email}? The account stays, but it can no longer run this shop.`)) return
    setError('')
    setNote('')
    try {
      await api.removeSupplierLogin(supplierId, login.userId)
      onRemoved(login.userId)
      setNote(`${login.email} was removed.`)
    } catch (reason) {
      setError(isApiError(reason) ? reason.message : 'Could not remove the login')
    }
  }

  return (
    <div className="mt-4 border-t border-ink-200 pt-4">
      <p className="text-sm font-semibold text-ink-900">Shop logins</p>
      {logins.length === 0 ? (
        <p className="mt-1 text-sm text-ink-600">Nobody can run this shop yet.</p>
      ) : (
        <ul className="mt-2 grid gap-2">
          {logins.map((login) => (
            <li key={login.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-ink-50 px-3 py-2 text-sm">
              <span>
                <span className="font-semibold text-ink-900">{login.email}</span>
                {login.contactName && <span className="text-ink-700"> · {login.contactName}</span>}
              </span>
              <button type="button" className="font-semibold text-danger" onClick={() => void handleRemove(login)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {!showForm && (
        <button type="button" className="mt-2 text-sm font-semibold text-accent-800" onClick={() => { setAdding(true); setNote('') }}>
          + Add another login
        </button>
      )}
      {showForm && <form className="mt-3 flex flex-wrap items-start gap-2" onSubmit={handleAdd} noValidate>
        <label className="sr-only" htmlFor={`login-${supplierId}`}>Account email</label>
        <input
          id={`login-${supplierId}`}
          type="email"
          value={email}
          placeholder="Email of a signed-up account"
          onChange={(event) => setEmail(event.target.value)}
          className="h-10 min-w-0 flex-1 rounded-md border border-ink-300 bg-white px-3 text-sm"
        />
        <Button type="submit" size="sm" variant="secondary" disabled={pending || !email.trim()}>
          {pending ? 'Adding…' : 'Add login'}
        </Button>
        {adding && logins.length > 0 && (
          <Button type="button" size="sm" variant="ghost" onClick={() => { setAdding(false); setEmail(''); setError('') }}>Cancel</Button>
        )}
      </form>}
      {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
      {note && <p role="status" className="mt-1 text-sm text-ink-800">{note}</p>}
    </div>
  )
}
