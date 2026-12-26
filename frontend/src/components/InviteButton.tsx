import { useState } from 'react'
import { Button } from './Button'

/** Copies a link to a public page of this site. */
export function InviteButton({ path }: { path: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const link = `${window.location.origin}${path}`

  async function copy() {
    const copied = await copyText(link)
    setState(copied ? 'copied' : 'failed')
    if (copied) window.setTimeout(() => setState('idle'), 3000)
  }

  return (
    <div>
      <Button size="xl" variant="onBrand" onClick={() => void copy()}>{state === 'copied' ? 'Invite link copied' : 'Copy invite link'}</Button>
      <p role="status" className="sr-only">{state === 'copied' ? 'Invite link copied' : ''}</p>
      {state === 'failed' && <p role="alert" className="mt-3 text-on-brand-soft">Copy this link: <span className="break-all text-white select-all">{link}</span></p>}
    </div>
  )
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // The clipboard API is missing on plain http sites, so fall back to a selection.
    const field = document.createElement('textarea')
    field.value = text
    field.style.position = 'fixed'
    field.style.opacity = '0'
    document.body.append(field)
    field.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      field.remove()
    }
  }
}
