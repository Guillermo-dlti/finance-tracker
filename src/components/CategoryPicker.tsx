import { useState } from 'react'
import { byName, RECENT_CATEGORY_COUNT, recentCategories } from '../features/categories/categoryOrder'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

export interface PickerCategory {
  id: string
  name: string
}

export interface CategorySheetProps {
  open: boolean
  onClose: () => void
  /** Sheet title, e.g. "Categoría". */
  title: string
  /** Every choice. With `groups`, the groups take its place under "Recientes". */
  options: PickerCategory[]
  /** Categories of the latest transactions, newest first. */
  recentIds: (string | null)[]
  /** The chosen category; null when none (or "all", with `noneLabel`). */
  value: string | null
  onChange: (id: string | null) => void
  /** Choice for "no category" on top, e.g. "Todas las categorías" in filters. */
  noneLabel?: string
  /** Options split under headers (Gastos / Ingresos) instead of one "Todas". */
  groups?: { title: string; options: PickerCategory[] }[]
}

/**
 * iOS-style picker in a sheet: the recently used categories on top, then all
 * of them in alphabetical order; the chosen one has a check mark. Choosing
 * closes the sheet.
 */
export function CategorySheet({
  open,
  onClose,
  title,
  options,
  recentIds,
  value,
  onChange,
  noneLabel,
  groups,
}: CategorySheetProps) {
  // Recents only help when the full list is longer than them.
  const all = groups?.flatMap((g) => g.options) ?? options
  const recent =
    all.length > RECENT_CATEGORY_COUNT ? recentCategories(all, recentIds) : []
  const sections = [
    ...(recent.length > 0 ? [{ title: 'Recientes', options: recent }] : []),
    ...(groups ?? [{ title: recent.length > 0 ? 'Todas' : '', options }])
      .filter((g) => g.options.length > 0)
      .map((g) => ({ ...g, options: byName(g.options) })),
  ]

  function choose(id: string | null) {
    onChange(id)
    onClose()
  }

  return (
    <Sheet open={open} title={title} onClose={onClose} className="sheet--picker">
      {noneLabel && (
        <div className="section">
          <div className="group" role="listbox" aria-label={title}>
            <PickerOption label={noneLabel} selected={value === null} onSelect={() => choose(null)} />
          </div>
        </div>
      )}
      {sections.map((section) => (
        <div className="section" key={section.title || 'all'}>
          {section.title && (
            <div className="section__header">
              <h3 className="section__title">{section.title}</h3>
            </div>
          )}
          <div className="group" role="listbox" aria-label={section.title || title}>
            {section.options.map((c) => (
              <PickerOption
                key={c.id}
                label={c.name}
                selected={value === c.id}
                onSelect={() => choose(c.id)}
              />
            ))}
          </div>
        </div>
      ))}
      {all.length === 0 && <p className="muted">No hay categorías de este tipo.</p>}
    </Sheet>
  )
}

function PickerOption({
  label,
  selected,
  onSelect,
}: {
  label: string
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      className={`row picker-option${selected ? ' picker-option--selected' : ''}`}
      onClick={onSelect}
    >
      <span className="row__title">{label}</span>
      {selected && <Icon name="check" size={20} strokeWidth={2.4} className="picker-option__check" />}
    </button>
  )
}

/**
 * A form row "Categoría · Comida ›" that opens the picker. The note goes
 * after the label, e.g. "sugerida".
 */
export function CategoryRow({
  label = 'Categoría',
  note,
  options,
  recentIds,
  value,
  onChange,
  placeholder = 'Elige',
}: {
  label?: string
  note?: string
  options: PickerCategory[]
  recentIds: (string | null)[]
  value: string | null
  onChange: (id: string) => void
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const chosen = options.find((c) => c.id === value)
  return (
    <>
      <button
        type="button"
        className="row field-row category-row"
        aria-haspopup="dialog"
        aria-label={`${label}${note ? ` (${note})` : ''}: ${chosen?.name ?? 'sin elegir'}`}
        onClick={() => setOpen(true)}
      >
        <span className="row__title">
          {label}
          {note && <span className="category-row__note"> · {note}</span>}
        </span>
        <span
          className={`field-row__value${chosen ? '' : ' field-row__value--placeholder'}`}
        >
          <span className="field-row__text">{chosen?.name ?? placeholder}</span>
          <Icon name="chevronRight" size={14} strokeWidth={2.2} className="row__chevron" />
        </span>
      </button>
      <CategorySheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        options={options}
        recentIds={recentIds}
        value={value}
        onChange={(id) => id && onChange(id)}
      />
    </>
  )
}
