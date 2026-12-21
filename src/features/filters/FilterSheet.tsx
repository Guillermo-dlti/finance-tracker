import type { ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { Sheet } from '../../components/Sheet'
import { byName } from '../categories/categoryOrder'
import { StackLogo } from '../home/AccountCard'
import { cardText } from '../home/homeText'
import type { Account } from '../../lib/types'
import type { FilterChip } from './filters'

/** Round 38 px button beside the title; a dot on it while any filter is on. */
export function FilterButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      className="filter-button"
      aria-label={count > 0 ? `Filtros, ${count} ${count === 1 ? 'activo' : 'activos'}` : 'Filtros'}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      <Icon name="filter" size={20} strokeWidth={2} />
      {count > 0 && <span className="filter-button__dot" aria-hidden="true" />}
    </button>
  )
}

/**
 * "Filtros" sheet: "Limpiar" on the left, "Listo" on the right. Filters
 * apply as they are touched, so closing it any way keeps them.
 */
export function FilterSheet({
  open,
  onClose,
  onClear,
  canClear,
  children,
}: {
  open: boolean
  onClose: () => void
  onClear: () => void
  canClear: boolean
  children: ReactNode
}) {
  return (
    <Sheet
      open={open}
      title="Filtros"
      onClose={onClose}
      className="sheet--filters"
      leading={
        <button type="button" className="sheet__cancel" disabled={!canClear} onClick={onClear}>
          Limpiar
        </button>
      }
      trailing={
        <button type="button" className="sheet__cancel sheet__done" onClick={onClose}>
          Listo
        </button>
      }
    >
      {children}
    </Sheet>
  )
}

/** A titled block of the filter sheet. */
export function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section" aria-label={title}>
      <div className="section__header">
        <h3 className="section__title">{title}</h3>
      </div>
      {children}
    </section>
  )
}

/**
 * Accounts as small cards (same colors as the Home cards), several at once.
 * A chosen card gets an accent ring and a check; none chosen means all.
 */
export function AccountChoices({
  accounts,
  selected,
  onToggle,
}: {
  accounts: readonly Account[]
  selected: readonly string[]
  onToggle: (id: string) => void
}) {
  return (
    <div className="account-choices">
      {accounts.map((account) => {
        const text = cardText(account, undefined)
        const on = selected.includes(account.id)
        return (
          <button
            key={account.id}
            type="button"
            className={`account-choice${on ? ' account-choice--on' : ''}${account.archived ? ' account-choice--archived' : ''}`}
            aria-pressed={on}
            aria-label={`${account.name}, ${text.kind.toLowerCase()}${text.lastFour ? ` terminación ${text.lastFour}` : ''}${account.archived ? ', archivada' : ''}`}
            onClick={() => onToggle(account.id)}
          >
            <span className={`account-card account-card--${account.type} account-card--mini`}>
              <span className="account-card__shine" aria-hidden="true" />
              <span className="account-card__top">
                <StackLogo size={20} />
                <span className="account-card__kind">
                  {account.archived ? 'Archivada' : text.kind}
                </span>
              </span>
              <span className="account-card__bottom">
                <span className="account-card__name">{account.name}</span>
                {text.lastFour && <span className="account-card__ending">· {text.lastFour}</span>}
              </span>
            </span>
            {on && (
              <span className="account-choice__check" aria-hidden="true">
                <Icon name="check" size={13} strokeWidth={3} />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Grouped iOS list of categories with a check on each chosen one. */
export function CategoryChecklist({
  groups,
  selected,
  onToggle,
}: {
  groups: { title: string; options: readonly { id: string; name: string }[] }[]
  selected: readonly string[]
  onToggle: (id: string) => void
}) {
  return (
    <>
      {groups
        .filter((g) => g.options.length > 0)
        .map((group) => (
          <FilterSection key={group.title} title={group.title}>
            <div className="group">
              {byName([...group.options]).map((c) => {
                const on = selected.includes(c.id)
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    className={`row picker-option${on ? ' picker-option--selected' : ''}`}
                    onClick={() => onToggle(c.id)}
                  >
                    <span className="row__title">{c.name}</span>
                    {on && (
                      <Icon
                        name="check"
                        size={20}
                        strokeWidth={2.4}
                        className="picker-option__check"
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </FilterSection>
        ))}
    </>
  )
}

/** One scrolling row of the active filters; tapping a chip removes it. */
export function FilterChips({
  chips,
  onRemove,
}: {
  chips: readonly FilterChip[]
  onRemove: (chip: FilterChip) => void
}) {
  if (chips.length === 0) return null
  return (
    <div className="filter-chips" role="group" aria-label="Filtros activos">
      {chips.map((chip) => (
        <button
          key={`${chip.type}:${chip.id}`}
          type="button"
          className="filter-chip"
          aria-label={`Quitar filtro: ${chip.label}`}
          onClick={() => onRemove(chip)}
        >
          {chip.label}
          <Icon name="close" size={12} strokeWidth={2.6} />
        </button>
      ))}
    </div>
  )
}
