import { useState } from 'react'
import { isApiError } from '../lib/app-state'
import { cn, formatDateTime, formatDisputeCategory, formatDisputeStatus, formatMoney } from '../lib/format'
import { mediaUrl } from '../lib/media'
import { api } from '../lib/api'
import type { ApiDispute, DisputeMessage } from '../types/catalog'

export const MAX_DISPUTE_PHOTOS = 4

/** Colored pill with the dispute's current state. */
export function DisputeStatusBadge({ dispute }: { dispute: Pick<ApiDispute, 'status' | 'decision' | 'supplierResponse' | 'messages'> }) {
  const tone = dispute.status === 'open'
    ? 'bg-warning-soft text-warning'
    : dispute.status === 'withdrawn'
      ? 'bg-ink-100 text-ink-700'
      : dispute.decision === 'buyer'
        ? 'bg-success-soft text-success'
        : 'bg-ink-100 text-ink-800'
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-semibold', tone)}>
      {formatDisputeStatus(dispute)}
    </span>
  )
}

/** Thumbnails that open the full photo in a new tab. */
export function PhotoStrip({ photos, label }: { photos: string[]; label: string }) {
  if (photos.length === 0) return null
  return (
    <ul className="mt-2 flex flex-wrap gap-2" aria-label={label}>
      {photos.map((photo, index) => (
        <li key={photo}>
          <a href={mediaUrl(photo)} target="_blank" rel="noreferrer" className="block">
            <img
              src={mediaUrl(photo)}
              alt={`${label} ${index + 1}`}
              className="size-20 rounded-md border border-ink-200 object-cover"
            />
          </a>
        </li>
      ))}
    </ul>
  )
}

/** Lets someone attach up to four photos, uploading each as it is chosen. */
export function PhotoPicker({
  id,
  photos,
  onChange,
  upload,
  label = 'Photos (optional)',
}: {
  id: string
  photos: string[]
  onChange: (photos: string[]) => void
  upload: (file: File) => Promise<string>
  label?: string
}) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const full = photos.length >= MAX_DISPUTE_PHOTOS

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setError('')
    const room = MAX_DISPUTE_PHOTOS - photos.length
    const chosen = Array.from(files).slice(0, room)
    if (files.length > room) setError(`You can add ${MAX_DISPUTE_PHOTOS} photos at most.`)
    setUploading(true)
    const added: string[] = []
    try {
      for (const file of chosen) added.push(await upload(file))
    } catch (reason) {
      setError(isApiError(reason) ? reason.message : 'A photo could not be uploaded')
    } finally {
      setUploading(false)
      if (added.length > 0) onChange([...photos, ...added])
    }
  }

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink-900">{label}</label>
      <p className="mt-0.5 text-xs text-ink-600">Up to {MAX_DISPUTE_PHOTOS} JPEG, PNG, or WebP photos, 5 MB each.</p>
      <input
        id={id}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        disabled={uploading || full}
        className="mt-1.5 block w-full text-sm disabled:opacity-50"
        onChange={(event) => {
          void handleFiles(event.target.files)
          event.target.value = ''
        }}
      />
      {uploading && <p className="mt-1 text-sm text-ink-700">Uploading…</p>}
      {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
      {photos.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {photos.map((photo, index) => (
            <li key={photo} className="relative">
              <img src={mediaUrl(photo)} alt={`Photo ${index + 1}`} className="size-20 rounded-md border border-ink-200 object-cover" />
              <button
                type="button"
                onClick={() => onChange(photos.filter((item) => item !== photo))}
                className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-ink-900 text-xs font-bold text-white"
                aria-label={`Remove photo ${index + 1}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The dispute as a timeline: complaint, supplier response, decision. */
export function DisputeThread({ dispute, buyerLabel = 'Buyer' }: { dispute: ApiDispute; buyerLabel?: string }) {
  return (
    <ol className="mt-3 grid gap-3 border-l-2 border-ink-200 pl-4">
      <li>
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">
          {buyerLabel} · {formatDateTime(dispute.createdAt)}
        </p>
        <p className="mt-1 text-sm font-semibold text-ink-900">{formatDisputeCategory(dispute.category)}</p>
        <p className="mt-0.5 text-sm text-ink-800">{dispute.reason}</p>
        <PhotoStrip photos={dispute.photos ?? []} label="Buyer photo" />
      </li>
      <li>
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">
          Supplier{dispute.supplierRespondedAt ? ` · ${formatDateTime(dispute.supplierRespondedAt)}` : ''}
        </p>
        {dispute.supplierResponse ? (
          <>
            <p className="mt-1 text-sm text-ink-800">{dispute.supplierResponse}</p>
            <PhotoStrip photos={dispute.supplierPhotos ?? []} label="Supplier photo" />
          </>
        ) : (
          <p className="mt-1 text-sm text-ink-600">
            {dispute.status === 'open' ? 'No response yet.' : 'The supplier did not respond.'}
          </p>
        )}
      </li>
      {(dispute.messages ?? []).map((message) => (
        <li key={message.id}>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">
            {messageAuthor(message, buyerLabel)} · {formatDateTime(message.createdAt)}
          </p>
          <p className="mt-1 whitespace-pre-line text-sm text-ink-800">{message.body}</p>
          <PhotoStrip photos={message.photos ?? []} label={`${messageAuthor(message, buyerLabel)} photo`} />
        </li>
      ))}
      {dispute.status !== 'open' && (
        <li>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">
            {dispute.status === 'withdrawn' ? 'Withdrawn' : 'Admin decision'}
            {dispute.resolvedAt ? ` · ${formatDateTime(dispute.resolvedAt)}` : ''}
          </p>
          <p className="mt-1 text-sm font-semibold text-ink-900">{formatDisputeStatus(dispute)}</p>
          {dispute.refundAmount > 0 && (
            <p className="mt-0.5 text-sm text-success">Refund: {formatMoney(dispute.refundAmount)}</p>
          )}
          {dispute.outcome && <p className="mt-0.5 text-sm text-ink-700">Note: {dispute.outcome}</p>}
        </li>
      )}
    </ol>
  )
}

function messageAuthor(message: DisputeMessage, buyerLabel: string) {
  if (message.authorRole === 'buyer') return buyerLabel
  if (message.authorRole === 'admin') return 'Admin'
  return message.authorName ? `Supplier · ${message.authorName}` : 'Supplier'
}

/**
 * Reply box under an open dispute. The buyer who opened it, the supplier and
 * admins can keep the conversation going until an admin decides.
 */
export function DisputeReply({
  disputeId,
  upload,
  placeholder,
  onPosted,
}: {
  disputeId: string
  upload: (file: File) => Promise<string>
  placeholder: string
  onPosted: (messages: DisputeMessage[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 text-sm font-semibold text-accent-800">
        Reply
      </button>
    )
  }

  async function handleSend() {
    setPending(true)
    setError('')
    try {
      const updated = await api.postDisputeMessage(disputeId, { message, photos })
      onPosted(updated.messages ?? [])
      setMessage('')
      setPhotos([])
      setOpen(false)
    } catch (reason) {
      setError(isApiError(reason) ? (reason.fieldErrors?.message ?? reason.message) : 'Could not send the message')
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      className="mt-3 grid gap-3 rounded-md border border-ink-200 bg-ink-50 p-3"
      onSubmit={(event) => {
        event.preventDefault()
        void handleSend()
      }}
    >
      <label className="block text-sm font-semibold text-ink-900" htmlFor={`reply-${disputeId}`}>
        Your reply
        <textarea
          id={`reply-${disputeId}`}
          value={message}
          rows={3}
          placeholder={placeholder}
          className="mt-1.5 block w-full rounded-md border border-ink-300 bg-white px-3 py-2 text-base font-normal text-ink-900"
          onChange={(event) => setMessage(event.target.value)}
        />
      </label>
      <PhotoPicker id={`reply-photos-${disputeId}`} photos={photos} onChange={setPhotos} upload={upload} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="h-10 rounded-md bg-accent-700 px-3 text-sm font-semibold text-white hover:bg-accent-800 disabled:opacity-60">
          {pending ? 'Sending…' : 'Send reply'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-md px-3 text-sm font-semibold text-ink-800 hover:bg-ink-100">
          Cancel
        </button>
      </div>
    </form>
  )
}
