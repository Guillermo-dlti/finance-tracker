import { useState, type FormEvent } from 'react'
import { BackHeader } from '../../components/BackHeader'
import { TextRow } from '../../components/FormRows'
import { GroupedSection } from '../../components/GroupedSection'
import { ListRow } from '../../components/ListRow'
import { QueryState } from '../../components/QueryState'
import { SegmentedControl } from '../../components/SegmentedControl'
import { Sheet } from '../../components/Sheet'
import { useCategories, useSaveCategory, useSetCategoryArchived } from '../../data/categories'
import { dbErrorMessage } from '../../lib/dbErrors'
import type { Category, CategoryKind } from '../../lib/types'

const KIND_OPTIONS: { value: CategoryKind; label: string }[] = [
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Ingresos' },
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
      <BackHeader title="Categorías" backTo="/mas" backLabel="Más" />

      <SegmentedControl
        label="Tipo de categoría"
        options={KIND_OPTIONS}
        value={kind}
        onChange={setKind}
      />

      <button type="button" className="button button--primary" onClick={() => setEditing({})}>
        Nueva categoría
      </button>

      {categories.isPending || categories.error ? (
        <QueryState error={categories.error} onRetry={() => categories.refetch()} />
      ) : (
        <>
          {active.length > 0 && (
            <GroupedSection>
              <CategoryRows categories={active} onSelect={(c) => setEditing({ category: c })} />
            </GroupedSection>
          )}
          {archived.length > 0 && (
            <GroupedSection title="Archivadas">
              <CategoryRows categories={archived} onSelect={(c) => setEditing({ category: c })} />
            </GroupedSection>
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

function CategoryRows({
  categories,
  onSelect,
}: {
  categories: Category[]
  onSelect: (c: Category) => void
}) {
  return (
    <>
      {categories.map((c) => (
        <ListRow
          key={c.id}
          title={c.name}
          subtitle={categoryNote(c)}
          chevron
          onClick={() => onSelect(c)}
        />
      ))}
    </>
  )
}

/** What makes a category special, under its name. */
function categoryNote(c: Category): string | undefined {
  if (c.role === 'loans') return 'Para lo que prestas'
  if (c.role === 'debt_settlement') return 'No cuenta en el presupuesto'
  if (c.is_fixed) return 'Fija'
  if (c.is_refund) return 'Reembolso'
  return undefined
}

export function CategoryForm({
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
  const effectiveKind = category?.kind ?? kind
  const role = category?.role ?? null
  const [isRefund, setIsRefund] = useState(category?.is_refund ?? false)
  const [isFixed, setIsFixed] = useState(category?.is_fixed ?? false)
  const [validationError, setValidationError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return setValidationError('Escribe un nombre.')
    setValidationError(null)
    save.mutate(
      {
        id: category?.id,
        input: {
          name,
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
      <GroupedSection
        footer={
          role === 'loans' ? (
            <span>
              Categoría del sistema para lo que prestas: el préstamo cuenta como gasto hasta que te
              paguen, y su pago lo cubre como reembolso. Puedes cambiarle el nombre.
            </span>
          ) : role === 'debt_settlement' ? (
            <span>
              Categoría del sistema para pagar o cobrar deudas anotadas sin movimiento: mueve el
              saldo de la cuenta pero no cuenta en el presupuesto. Puedes cambiarle el nombre.
            </span>
          ) : effectiveKind === 'expense' ? (
            <span id="category-fixed-hint">
              Gasto fijo: como la renta o las suscripciones. Su monto planeado se aparta del
              presupuesto desde el día 1; lo capturas en Presupuesto → Editar.
            </span>
          ) : (
            <span id="category-refund-hint">
              Reembolso: no cuenta como ingreso, se resta de lo que gastaste en el mes. Al
              registrarlo puedes repartirlo entre las categorías de gasto que cubre.
            </span>
          )
        }
      >
        <TextRow label="Nombre" placeholder="Ej. Comida" maxLength={40} value={name} onChange={setName} />
        {effectiveKind === 'expense' && !role && (
          <label className="row field-row">
            <span className="row__title field-row__label">Es gasto fijo</span>
            <input
              type="checkbox"
              className="field-row__check"
              checked={isFixed}
              aria-describedby="category-fixed-hint"
              onChange={(e) => setIsFixed(e.target.checked)}
            />
          </label>
        )}
        {effectiveKind === 'income' && !role && (
          <label className="row field-row">
            <span className="row__title field-row__label">Es reembolso</span>
            <input
              type="checkbox"
              className="field-row__check"
              checked={isRefund}
              aria-describedby="category-refund-hint"
              onChange={(e) => setIsRefund(e.target.checked)}
            />
          </label>
        )}
      </GroupedSection>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="quick-entry__actions">
        <button className="button button--primary" type="submit" disabled={busy}>
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </button>
        {category && (
          <button className="button button--link" type="button" disabled={busy} onClick={toggleArchived}>
            {category.archived ? 'Desarchivar' : 'Archivar'}
          </button>
        )}
      </div>
    </form>
  )
}
