import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from './Button'
import { isApiError } from '../lib/app-state'
import type { ApiReview } from '../types/catalog'

export function Stars({ value }: { value: number }) {
  const score = Math.max(0, Math.min(5, value))
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${score.toFixed(1)} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((index) => {
        const fill = Math.max(0, Math.min(1, score - index))
        return (
          <span key={index} className="relative inline-block h-4 w-4 text-ink-300">
            <StarGlyph />
            <span className="absolute inset-y-0 left-0 overflow-hidden text-amber-500" style={{ width: `${fill * 100}%` }}>
              <StarGlyph />
            </span>
          </span>
        )
      })}
    </span>
  )
}

function StarGlyph({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
      <path fill="currentColor" d="M10 1.6 12.5 7l5.9.5-4.5 3.8 1.4 5.8L10 14.6 4.7 17.1l1.4-5.8L1.6 7.5 7.5 7z" />
    </svg>
  )
}

export function RatingLink({ to, rating = 0, count = 0 }: { to: string; rating?: number; count?: number }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2 text-sm text-ink-800">
      <Stars value={count ? rating : 0} />
      <span>{count ? `${rating.toFixed(1)} · ${count}` : 'No reviews'}</span>
    </Link>
  )
}

export function ReviewList({ reviews }: { reviews: ApiReview[] }) {
  if (reviews.length === 0) {
    return <p className="mt-3 text-sm text-ink-700">No reviews yet.</p>
  }
  return (
    <ul className="mt-4 grid gap-3">
      {reviews.map((review) => (
        <li key={review.id} className="rounded-md border border-ink-200 p-3">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-900">
            <span>{review.author}</span>
            <Stars value={review.rating} />
          </p>
          <p className="mt-1 text-sm text-ink-800">{review.body}</p>
        </li>
      ))}
    </ul>
  )
}

/** The average and how many reviews gave each number of stars. */
export function ReviewSummary({ rating, reviews }: { rating: number; reviews: ApiReview[] }) {
  return (
    <div>
      <p className="flex items-baseline gap-2.5">
        <span className="font-serif text-[56px] leading-none font-semibold">{rating.toFixed(1)}</span>
        <span className="text-muted">out of 5, {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</span>
      </p>
      <ul className="mt-5 grid gap-2 tabular-nums">
        {[5, 4, 3, 2, 1].map((star) => {
          const count = reviews.filter((review) => review.rating === star).length
          return (
            <li key={star} className="flex items-center gap-3">
              <span className="w-14">{star === 1 ? '1 star' : `${star} stars`}</span>
              <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded bg-ink-100">
                <span className="block h-2 bg-rating" style={{ width: `${reviews.length ? (count / reviews.length) * 100 : 0}%` }} />
              </span>
              <span className="w-5 text-right">{count}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Reviews as plain two-column text, for the product page. */
export function ReviewColumns({ reviews }: { reviews: ApiReview[] }) {
  return (
    <ul className="grid gap-x-10 sm:grid-cols-2">
      {reviews.map((review) => (
        <li key={review.id} className="border-b border-line py-4">
          <p className="flex items-center justify-between gap-3">
            <strong className="min-w-0 break-words">{review.author}</strong>
            <Stars value={review.rating} />
          </p>
          <p className="mt-1 break-words text-ink-soft">{review.body}</p>
        </li>
      ))}
    </ul>
  )
}

export function ReviewForm({ onSubmit }: { onSubmit: (rating: number, body: string) => Promise<void> }) {
  const [rating, setRating] = useState(0)
  const [body, setBody] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (rating < 1) {
      setMessage('Choose a rating from 1 to 5 stars')
      return
    }
    setPending(true)
    setMessage('')
    try {
      await onSubmit(rating, body)
      setBody('')
      setRating(0)
      setMessage('Review saved.')
    } catch (error) {
      const fields = isApiError(error) ? error.fieldErrors : undefined
      setMessage(fields?.body || fields?.rating || (isApiError(error) ? error.message : 'Could not save the review'))
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="mt-4 grid gap-3" onSubmit={handleSubmit}>
      {message && <p className="text-sm text-ink-800">{message}</p>}
      <StarPicker value={rating} onChange={(value) => { setRating(value); setMessage('') }} />
      <label className="block text-sm font-semibold text-ink-900">
        Review
        <textarea value={body} rows={3} onChange={(event) => setBody(event.target.value)} className="mt-1.5 w-full rounded-md border border-ink-300 bg-white px-3 py-2" />
      </label>
      <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save review'}</Button>
    </form>
  )
}

const ratingWords = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']

/** Five clickable stars. Hover previews, click chooses, arrow keys move. */
export function StarPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [hover, setHover] = useState(0)
  const shown = hover || value

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault()
      onChange(Math.min(5, (value || 0) + 1))
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault()
      onChange(Math.max(1, (value || 1) - 1))
    }
  }

  return (
    <div>
      <p id="rating-label" className="text-sm font-semibold text-ink-900">Rating</p>
      <div className="mt-1.5 flex items-center gap-3">
        <div
          role="radiogroup"
          aria-labelledby="rating-label"
          className="flex items-center gap-1"
          onMouseLeave={() => setHover(0)}
          onKeyDown={handleKey}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const lit = star <= shown
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={value === star}
                aria-label={`${star} star${star === 1 ? '' : 's'}, ${ratingWords[star]}`}
                tabIndex={value === star || (value === 0 && star === 1) ? 0 : -1}
                onClick={() => onChange(star)}
                onMouseEnter={() => setHover(star)}
                onFocus={() => setHover(0)}
                className={`rounded-md p-0.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700 ${lit ? 'text-amber-500' : 'text-ink-300'}`}
              >
                <StarGlyph className="h-9 w-9" />
              </button>
            )
          })}
        </div>
        <span className="min-w-20 text-sm font-semibold text-ink-700" aria-live="polite">
          {shown ? ratingWords[shown] : 'Tap a star'}
        </span>
      </div>
    </div>
  )
}
