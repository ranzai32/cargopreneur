import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, exampleMode } from '../lib/api'
import type { ApiSupplier } from '../types/catalog'

/** How a buyer in the order can reach the supplier. */
export function SupplierContact({ supplierId, supplierName }: { supplierId: string; supplierName: string }) {
  const [supplier, setSupplier] = useState<ApiSupplier | null>(null)

  useEffect(() => {
    if (exampleMode) return
    let cancel = false
    api.supplier(supplierId)
      .then((item) => {
        if (!cancel) setSupplier(item)
      })
      .catch(() => undefined)
    return () => {
      cancel = true
    }
  }, [supplierId])

  const email = supplier?.contactEmail
  const phone = supplier?.contactPhone

  return (
    <section>
      <h2 className="font-serif text-2xl font-semibold">Need help?</h2>
      <p className="mt-1 text-ink-soft">
        Ask <Link to={`/suppliers/${supplierId}`} className="font-semibold text-accent-700">{supplierName}</Link> about delivery or the goods.
        After delivery, you can also open a dispute on this page for an admin to decide.
      </p>
      {email || phone ? (
        <p className="flex flex-wrap gap-x-7 font-semibold text-accent-700">
          {email && <a href={`mailto:${email}`} className="py-2.5 break-all">{email}</a>}
          {phone && <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className="py-2.5">{phone}</a>}
        </p>
      ) : (
        <p className="mt-2 text-muted">This supplier has not added contact details yet.</p>
      )}
    </section>
  )
}

export function ContactLines({ email, phone }: { email?: string; phone?: string }) {
  if (!email && !phone) {
    return <p className="mt-3 text-sm text-ink-600">This supplier has not added contact details yet.</p>
  }
  return (
    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
      {email && (
        <div className="rounded-md bg-ink-50 px-3 py-2">
          <dt className="text-xs font-semibold text-ink-600">Email</dt>
          <dd className="mt-0.5"><a href={`mailto:${email}`} className="font-semibold text-accent-800 break-all">{email}</a></dd>
        </div>
      )}
      {phone && (
        <div className="rounded-md bg-ink-50 px-3 py-2">
          <dt className="text-xs font-semibold text-ink-600">Phone</dt>
          <dd className="mt-0.5"><a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className="font-semibold text-accent-800">{phone}</a></dd>
        </div>
      )}
    </dl>
  )
}
