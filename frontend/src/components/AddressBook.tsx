import { useEffect, useState } from 'react'
import { createAddress, loadAddresses, removeAddress, updateAddress } from '../lib/addresses'
import type { SavedAddress } from '../lib/api'
import { fieldErrorsOf, isApiError } from '../lib/app-state'
import { AddressEditor } from './AddressEditor'
import type { AddressDraft } from './AddressEditor'
import { Card } from './Card'

/** The delivery addresses offered at checkout. */
export function AddressBook({ userId }: { userId: string }) {
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null)
  const [editor, setEditor] = useState<AddressDraft | null>(null)
  const [removing, setRemoving] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let cancel = false
    loadAddresses(userId)
      .then((items) => {
        if (!cancel) setAddresses(items)
      })
      .catch((reason) => {
        if (!cancel) setMessage(isApiError(reason) ? reason.message : 'Addresses could not be loaded')
      })
    return () => {
      cancel = true
    }
  }, [userId])

  async function save(draft: AddressDraft) {
    setPending(true)
    setMessage('')
    try {
      const saved = draft.id ? await updateAddress(userId, draft.id, draft) : await createAddress(userId, draft)
      setAddresses((current) => [saved, ...(current ?? []).filter((item) => item.id !== saved.id)])
      setEditor(null)
    } catch (reason) {
      const errors = fieldErrorsOf(reason)
      setEditor((current) => current && { ...current, errors })
      if (!errors.line && !errors.label) setMessage(isApiError(reason) ? reason.message : 'Could not save the address')
    } finally {
      setPending(false)
    }
  }

  async function remove(id: string) {
    setPending(true)
    setMessage('')
    try {
      await removeAddress(userId, id)
      setAddresses((current) => (current ?? []).filter((item) => item.id !== id))
      setEditor((current) => (current?.id === id ? null : current))
    } catch (reason) {
      setMessage(isApiError(reason) ? reason.message : 'Could not remove the address')
    } finally {
      setRemoving('')
      setPending(false)
    }
  }

  return (
    <Card className="self-start p-6">
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-serif text-2xl text-ink-950">Delivery addresses</h2>
        {addresses && !editor && (
          <button type="button" className="text-sm font-semibold text-accent-800" onClick={() => setEditor({ label: '', line: '' })}>
            Add an address
          </button>
        )}
      </div>
      <p className="mt-1 text-sm text-ink-700">You choose one of these at checkout. Orders you already paid for keep their address.</p>
      {message && <p role="alert" className="mt-3 text-sm text-danger">{message}</p>}
      {editor && (
        <AddressEditor draft={editor} pending={pending} onChange={setEditor} onCancel={() => setEditor(null)} onSave={() => void save(editor)} />
      )}
      {!addresses && !message && <p className="mt-4 text-sm text-ink-700">Loading…</p>}
      {addresses?.length === 0 && !editor && <p className="mt-4 text-sm text-ink-700">No saved addresses yet.</p>}
      {addresses && addresses.length > 0 && (
        <ul className="mt-4 divide-y divide-ink-200 border-t border-ink-200">
          {addresses.map((item) => (
            <li key={item.id} className="py-3">
              <p className="break-words font-semibold text-ink-950">{item.label}</p>
              <p className="mt-0.5 break-words text-sm text-ink-700">{item.line}</p>
              <div className="mt-2 flex flex-wrap gap-4 text-sm font-semibold">
                {removing === item.id ? (
                  <>
                    <button type="button" className="text-danger" disabled={pending} onClick={() => void remove(item.id)}>Yes, remove it</button>
                    <button type="button" className="text-ink-700" disabled={pending} onClick={() => setRemoving('')}>Keep it</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="text-accent-800" aria-label={`Edit ${item.label}`} onClick={() => setEditor({ id: item.id, label: item.label, line: item.line })}>Edit</button>
                    <button type="button" className="text-ink-700" aria-label={`Remove ${item.label}`} onClick={() => setRemoving(item.id)}>Remove</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
