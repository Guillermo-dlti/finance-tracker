import { SwitchRow } from '../../components/SwitchRow'
import type { SenderMemory } from './senderMemory'

/**
 * "Recordar esta cuenta para {persona}", with why it starts off when it does.
 * A grouped-list row: the caller puts it in a group.
 */
export function RememberSenderRow({
  memory,
  checked,
  disabled,
  onChange,
}: {
  memory: SenderMemory
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <SwitchRow
      title={memory.title}
      subtitle={memory.note ?? undefined}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
    />
  )
}
