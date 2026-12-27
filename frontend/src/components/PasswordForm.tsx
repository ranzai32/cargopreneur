import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, exampleMode } from '../lib/api'
import { fieldErrorsOf, isApiError } from '../lib/app-state'
import { Button } from './Button'
import { Card } from './Card'
import { TextField } from './TextField'

const empty = { currentPassword: '', newPassword: '', repeat: '' }

export function PasswordForm() {
  const [form, setForm] = useState(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)

  function update(key: keyof typeof empty, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (!form.currentPassword) next.currentPassword = 'Enter your current password'
    if (form.newPassword.length < 8) next.newPassword = 'Password must be at least 8 characters'
    else if (form.newPassword !== form.repeat) next.repeat = 'The two passwords do not match'
    setErrors(next)
    setMessage('')
    setSaved(false)
    if (Object.keys(next).length > 0) return
    setPending(true)
    try {
      if (!exampleMode) await api.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword })
      setForm(empty)
      setSaved(true)
    } catch (error) {
      const fields = fieldErrorsOf(error)
      setErrors(fields)
      if (Object.keys(fields).length === 0) setMessage(isApiError(error) ? error.message : 'Password could not be changed')
    } finally {
      setPending(false)
    }
  }

  return (
    <Card className="self-start p-6">
      <h2 className="font-serif text-2xl text-ink-950">Password</h2>
      <p className="mt-1 text-sm text-ink-700">Changing it signs you out on your other devices.</p>
      <form className="mt-4 grid gap-4" onSubmit={handleSubmit} noValidate>
        <TextField id="currentPassword" label="Current password" type="password" autoComplete="current-password" value={form.currentPassword} error={errors.currentPassword} onChange={(event) => update('currentPassword', event.target.value)} />
        <TextField id="newPassword" label="New password" type="password" autoComplete="new-password" value={form.newPassword} error={errors.newPassword} onChange={(event) => update('newPassword', event.target.value)} />
        <TextField id="repeatPassword" label="Repeat the new password" type="password" autoComplete="new-password" value={form.repeat} error={errors.repeat} onChange={(event) => update('repeat', event.target.value)} />
        {message && <p role="alert" className="text-sm text-danger">{message}</p>}
        {saved && <p role="status" className="text-sm text-success">Password changed.</p>}
        <Button type="submit" className="w-fit" disabled={pending}>{pending ? 'Saving…' : 'Change password'}</Button>
      </form>
    </Card>
  )
}
