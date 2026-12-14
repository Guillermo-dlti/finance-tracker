import { useState, type CSSProperties, type FormEvent } from 'react'
import { BackHeader } from '../../components/BackHeader'
import { QueryState } from '../../components/QueryState'
import { Sheet } from '../../components/Sheet'
import { useCategories, useSaveCategory, useSetCategoryArchived } from '../../data/categories'
import { dbErrorMessage } from '../../lib/dbErrors'
import type { Category, CategoryKind } from '../../lib/types'

const KIND_LABELS: Record<CategoryKind, string> = { expense: 'Gastos', income: 'Ingresos' }

const CATEGORY_COLORS = [
  '#ea580c', '#ca8a04', '#16a34a', '#0d9488', '#0891b2',
  '#2563eb', '#4f46e5', '#9333ea', '#db2777', '#dc2626', '#6b7280',
]

const ICON_SUGGESTIONS = [
  '🍽️', '🛒', '🚌', '⛽', '🏠', '💡', '🩺', '👕', '🎬', '📺', '📚', '🎁',
  '☕', '🍺', '🐶', '✈️', '💇', '🏋️', '🚗', '📱', '💼', '💰', '📈', '📦',
]

type Editing = { category?: Category } | null

export function CategoriesScreen() {
  const categories = useCategories()
  const [kind, setKind] = useState<CategoryKind>('expense')
  const [editing, setEditing] = useState<Editing>(null)

  const ofKind = (categories.data ?? []).filter((c) => c.kind === kind)
  const active = ofKind.filter((c) => !c.archived)
  const archived = ofKind.filter((c) => c.archived)
  const nextSortOrder = Math.max(0, ...ofKind.map((c) => c.sort_order)) + 10

  return (
    <main className="screen">
      <BackHeader title="Categorías" backTo="/ajustes" />

      <div className="segmented" role="group" aria-label="Tipo de categoría">
        {(['expense', 'income'] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={`segmented__item${kind === k ? ' segmented__item--active' : ''}`}
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
          >
            {KIND_LABELS[k]}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="button button--primary"
        onClick={() => setEditing({})}
      >
        Nueva categoría
      </button>

      {categories.isPending || categories.error ? (
        <QueryState error={categories.error} onRetry={() => categories.refetch()} />
      ) : (
        <>
          <CategoryMenu categories={active} onSelect={(c) => setEditing({ category: c })} />
          {archived.length > 0 && (
            <section>
              <h2 className="section-title">Archivadas</h2>
              <CategoryMenu
                categories={archived}
                onSelect={(c) => setEditing({ category: c })}
              />
            </section>
          )}
        </>
      )}

      <Sheet
        open={editing !== null}
        title={editing?.category ? 'Editar categoría' : 'Nueva categoría'}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <CategoryForm
            key={editing.category?.id ?? `new-${kind}`}
            category={editing.category}
            kind={kind}
            nextSortOrder={nextSortOrder}
            onDone={() => setEditing(null)}
          />
        )}
      </Sheet>
    </main>
  )
}

function CategoryMenu({
  categories,
  onSelect,
}: {
  categories: Category[]
  onSelect: (c: Category) => void
}) {
  return (
    <ul className="menu">
      {categories.map((c) => (
        <li key={c.id}>
          <button type="button" className="menu__item" onClick={() => onSelect(c)}>
            <span className="menu__text menu__text--row">
              <span
                className="color-dot"
                style={{ background: c.color }}
                aria-hidden="true"
              />
              <span aria-hidden="true">{c.icon}</span>
              <span>{c.name}</span>
              {c.is_fixed && <span className="badge">Fijo</span>}
            </span>
            <span aria-hidden="true">›</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function CategoryForm({
  category,
  kind,
  nextSortOrder,
  onDone,
}: {
  category?: Category
  kind: CategoryKind
  nextSortOrder: number
  onDone: () => void
}) {
  const save = useSaveCategory()
  const setArchived = useSetCategoryArchived()
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? '📦')
  const [color, setColor] = useState(category?.color ?? CATEGORY_COLORS[0])
  const [isRefund, setIsRefund] = useState(category?.is_refund ?? false)
  const [isFixed, setIsFixed] = useState(category?.is_fixed ?? false)
  const effectiveKind = category?.kind ?? kind
  const [validationError, setValidationError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return setValidationError('Escribe un nombre.')
    if (!icon.trim()) return setValidationError('Elige un emoji.')
    setValidationError(null)
    save.mutate(
      {
        id: category?.id,
        input: {
          name,
          icon,
          color,
          kind: effectiveKind,
          is_refund: effectiveKind === 'income' && isRefund,
          is_fixed: effectiveKind === 'expense' && isFixed,
        },
        sortOrder: nextSortOrder,
      },
      { onSuccess: onDone },
    )
  }

  function toggleArchived() {
    if (!category) return
    setArchived.mutate({ id: category.id, archived: !category.archived }, { onSuccess: onDone })
  }

  const error =
    validationError ??
    (save.error ? dbErrorMessage(save.error) : null) ??
    (setArchived.error ? dbErrorMessage(setArchived.error) : null)
  const busy = save.isPending || setArchived.isPending

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <label className="field">
        <span className="field__label">Nombre</span>
        <input
          className="field__input"
          type="text"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>

      <div className="field">
        <label className="field__label" htmlFor="category-icon">
          Emoji
        </label>
        <input
          id="category-icon"
          className="field__input field__input--emoji"
          type="text"
          maxLength={16}
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
        />
        <div className="emoji-picker" role="group" aria-label="Sugerencias de emoji">
          {ICON_SUGGESTIONS.map((e) => (
            <button
              key={e}
              type="button"
              className={`emoji-picker__item${icon === e ? ' emoji-picker__item--active' : ''}`}
              onClick={() => setIcon(e)}
            >
              {e}
            </button>
          ))}
        </div>
      </div>

      <fieldset className="field">
        <legend className="field__label">Color</legend>
        <div className="color-picker">
          {CATEGORY_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-picker__item${color === c ? ' color-picker__item--active' : ''}`}
              style={{ '--swatch': c } as CSSProperties}
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </fieldset>

      {effectiveKind === 'expense' && (
        <div className="field">
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={isFixed}
              aria-describedby="category-fixed-hint"
              onChange={(e) => setIsFixed(e.target.checked)}
            />
            <span className="field__label">Es gasto fijo</span>
          </label>
          <span id="category-fixed-hint" className="field__hint">
            Como la renta o las suscripciones. Su monto planeado se aparta del presupuesto desde el
            día 1; lo capturas en Presupuesto → Editar.
          </span>
        </div>
      )}

      {effectiveKind === 'income' && (
        <div className="field">
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={isRefund}
              aria-describedby="category-refund-hint"
              onChange={(e) => setIsRefund(e.target.checked)}
            />
            <span className="field__label">Es reembolso</span>
          </label>
          <span id="category-refund-hint" className="field__hint">
            No cuenta como ingreso: se resta de lo que gastaste en el mes. Al registrarlo puedes
            repartirlo entre las categorías de gasto que cubre.
          </span>
        </div>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <button className="button button--primary" type="submit" disabled={busy}>
        {save.isPending ? 'Guardando…' : 'Guardar'}
      </button>
      {category && (
        <button
          className="button button--secondary"
          type="button"
          disabled={busy}
          onClick={toggleArchived}
        >
          {category.archived ? 'Desarchivar' : 'Archivar'}
        </button>
      )}
    </form>
  )
}
