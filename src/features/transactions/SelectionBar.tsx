import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CategorySheet } from '../../components/CategoryPicker'
import { HoldButton } from '../../components/HoldButton'
import { useDeleteTransaction, useSaveTransaction } from '../../data/transactions'
import type { Category, Transaction } from '../../lib/types'
import { bulkCategoryInput, commonCategoryKind } from './bulkCategory'

/** "1 movimiento" / "3 movimientos" */
function movements(n: number) {
  return n === 1 ? '1 movimiento' : `${n} movimientos`
}

/**
 * Glass bar that takes the tab bar's place in selection mode, with what can
 * be done to the selected transactions. Every change goes through the usual
 * mutations, one per transaction; the ones that fail stay selected
 * (`onSettled` gets their ids) so they can be tried again.
 */
export function SelectionBar({
  selected,
  categories,
  categoriesById,
  recentCategoryIds,
  onSettled,
}: {
  selected: Transaction[]
  categories: Category[]
  categoriesById: Map<string, Category>
  recentCategoryIds: (string | null)[]
  onSettled: (failedIds: string[]) => void
}) {
  const save = useSaveTransaction()
  const remove = useDeleteTransaction()
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState<'category' | 'delete' | null>(null)
  // Notices belong to the selection they were about: changing it clears them.
  const selectionKey = selected.map((t) => t.id).join(',')
  const [failure, setFailure] = useState<{ key: string; text: string } | null>(null)
  const [hintKey, setHintKey] = useState<string | null>(null)

  // The bar sits where the tab bar and the + button are; hide them meanwhile.
  useEffect(() => {
    document.body.dataset.selecting = ''
    return () => {
      delete document.body.dataset.selecting
    }
  }, [])

  const count = selected.length
  const kind = commonCategoryKind(selected)
  const options = kind
    ? categories.filter((c) => c.kind === kind && !c.archived)
    : []
  const sharedCategory = new Set(selected.map((t) => t.category_id)).size === 1
    ? selected[0].category_id
    : null

  async function run(
    action: 'category' | 'delete',
    task: (t: Transaction) => Promise<unknown>,
    verb: string,
  ) {
    setBusy(action)
    setFailure(null)
    setHintKey(null)
    const results = await Promise.allSettled(selected.map(task))
    const failed = selected.filter((_, i) => results[i].status === 'rejected').map((t) => t.id)
    setBusy(null)
    if (failed.length > 0) {
      const n = failed.length
      setFailure({
        key: failed.join(','),
        text: `${n === 1 ? 'No se pudo' : 'No se pudieron'} ${verb} ${movements(n)}. Revisa tu conexión.`,
      })
    }
    onSettled(failed)
  }

  function changeCategory(id: string | null) {
    const category = id ? categoriesById.get(id) : undefined
    if (!category) return
    void run(
      'category',
      (t) =>
        save.mutateAsync({
          id: t.id,
          input: bulkCategoryInput(
            t,
            category,
            t.category_id ? categoriesById.get(t.category_id) : undefined,
          ),
        }),
      'cambiar',
    )
  }

  function deleteAll() {
    void run('delete', (t) => remove.mutateAsync(t.id), 'borrar')
  }

  const failureText = failure?.key === selectionKey ? failure.text : null
  const status =
    failureText ??
    (hintKey === selectionKey
      ? 'Mantén presionado para borrar.'
      : count === 0
      ? 'Toca los movimientos que quieras elegir.'
      : !kind
        ? 'Elige solo gastos o solo ingresos.'
        : null)

  return createPortal(
    <div className="selection-bar" role="region" aria-label="Acciones de la selección">
      <p
        className={`selection-bar__status${failureText ? ' selection-bar__status--error' : ''}`}
        role="status"
      >
        {status}
      </p>
      <div className="selection-bar__actions">
        <button
          type="button"
          className="selection-bar__button"
          disabled={!kind || count === 0 || busy !== null}
          onClick={() => setPicking(true)}
        >
          {busy === 'category' ? 'Cambiando…' : 'Cambiar categoría'}
        </button>
        <HoldButton
          className="hold-button--compact"
          label={count > 0 ? `Borrar (${count})` : 'Borrar'}
          busyLabel="Borrando…"
          busy={busy === 'delete'}
          disabled={count === 0 || busy !== null}
          onConfirm={deleteAll}
          onTap={() => setHintKey(selectionKey)}
        />
      </div>
      <CategorySheet
        open={picking}
        onClose={() => setPicking(false)}
        title={`Categoría de ${movements(count)}`}
        options={options}
        recentIds={recentCategoryIds}
        value={sharedCategory}
        onChange={changeCategory}
      />
    </div>,
    document.body,
  )
}
