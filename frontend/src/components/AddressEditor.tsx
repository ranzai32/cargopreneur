import { AddressField } from './AddressField'
import { Button } from './Button'

export type AddressDraft = {
  id?: string
  label: string
  line: string
  errors?: Record<string, string>
}

export function AddressEditor({
  draft,
  pending,
  onChange,
  onCancel,
  onSave,
}: {
  draft: AddressDraft
  pending: boolean
  onChange: (draft: AddressDraft) => void
  onCancel: () => void
  onSave: () => void
}) {
  return (
    <div className="mt-3 grid gap-3 rounded-lg border border-ink-200 bg-white p-4">
      <label className="block" htmlFor="address-label">
        <span className="text-sm font-semibold text-ink-900">Name</span>
        <input
          id="address-label"
          value={draft.label}
          placeholder="Shop, warehouse, home"
          className="mt-1.5 h-11 w-full rounded-md border border-ink-300 px-3"
          onChange={(event) => onChange({ ...draft, label: event.target.value, errors: undefined })}
        />
        {draft.errors?.label && <span className="mt-1 block text-sm text-danger">{draft.errors.label}</span>}
      </label>
      <AddressField
        id="address-line"
        label="Street address"
        value={draft.line}
        error={draft.errors?.line}
        onChange={(line) => onChange({ ...draft, line, errors: undefined })}
      />
      <div className="flex gap-3">
        <Button disabled={pending} onClick={onSave}>{draft.id ? 'Save changes' : 'Save address'}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}
