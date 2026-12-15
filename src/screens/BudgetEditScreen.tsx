import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { BackHeader } from '../components/BackHeader'
import { QueryState } from '../components/QueryState'
import { useBudgetMonth, useSaveBudgetMonth } from '../data/budget'
import { useCategories } from '../data/categories'
import { budgetPlan, type BudgetConfig, type CategoryLimit, type IncomeSource } from '../lib/budget'
import { currentMonth, formatMonth } from '../lib/dates'
import { dbErrorMessage } from '../lib/dbErrors'
import { centsToInput, formatCents, parseAmountToCents } from '../lib/money'
import type { Category } from '../lib/types'

/** Only the current month is edited: past months keep their configuration. */
export function BudgetEditScreen() {
  const month = currentMonth()
  const config = useBudgetMonth(month)
  const categories = useCategories()

  return (
    <main className="screen">
      <BackHeader title="Editar presupuesto" backTo="/presupuesto" backLabel="Presupuesto" />
      <p className="muted">
        {formatMonth(month)}. Los cambios solo aplican a este mes; los meses siguientes copian lo
        que dejes aquí.
      </p>
      {config.isPending || config.error || categories.isPending || categories.error ? (
        <QueryState
          error={config.error ?? categories.error}
          onRetry={() => {
            config.refetch()
            categories.refetch()
          }}
        />
      ) : (
        <BudgetForm
          month={month}
          config={config.data}
          expenseCategories={categories.data.filter((c) => c.kind === 'expense' && !c.archived)}
          allCategories={categories.data}
        />
      )}
    </main>
  )
}

interface SourceRow {
  key: number
  name: string
  amount: string
}

interface LimitRow {
  key: number
  categoryId: string
  amount: string
}

let nextKey = 1

function BudgetForm({
  month,
  config,
  expenseCategories,
  allCategories,
}: {
  month: string
  config: BudgetConfig | null
  expenseCategories: Category[]
  allCategories: Category[]
}) {
  const navigate = useNavigate()
  const save = useSaveBudgetMonth()
  const [sources, setSources] = useState<SourceRow[]>(() =>
    config && config.sources.length > 0
      ? config.sources.map((s) => ({ key: nextKey++, name: s.name, amount: centsToInput(s.amountCents) }))
      : [{ key: nextKey++, name: '', amount: '' }],
  )
  const [savingsPct, setSavingsPct] = useState(config?.savingsPct ?? 10)
  const fixedCategories = expenseCategories.filter((c) => c.is_fixed)
  const isFixed = (id: string) => allCategories.some((c) => c.id === id && c.is_fixed)
  // Fixed categories: planned monthly amount, stored as the month's limit.
  const [fixedAmounts, setFixedAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (config?.limits ?? [])
        .filter((l) => isFixed(l.categoryId))
        .map((l) => [l.categoryId, centsToInput(l.limitCents)]),
    ),
  )
  const [limits, setLimits] = useState<LimitRow[]>(() =>
    (config?.limits ?? []).filter((l) => !isFixed(l.categoryId)).map((l) => ({
      key: nextKey++,
      categoryId: l.categoryId,
      amount: centsToInput(l.limitCents),
    })),
  )
  const [validationError, setValidationError] = useState<string | null>(null)

  // Valid rows only, for the live preview.
  const parsedSources: IncomeSource[] = sources.flatMap((s) => {
    const cents = parseAmountToCents(s.amount)
    return s.name.trim() && cents ? [{ name: s.name.trim(), amountCents: cents }] : []
  })
  const plan = budgetPlan(parsedSources, savingsPct)
  const fixedTotal = fixedCategories.reduce(
    (sum, c) => sum + (parseAmountToCents(fixedAmounts[c.id] ?? '') ?? 0),
    0,
  )

  const categoryName = (id: string) => {
    const c = allCategories.find((x) => x.id === id)
    return c ? `${c.icon} ${c.name}` : 'Categoría'
  }
  const usedCategoryIds = new Set(limits.map((l) => l.categoryId))
  const availableCategories = expenseCategories.filter(
    (c) => !usedCategoryIds.has(c.id) && !c.is_fixed,
  )

  function updateSource(key: number, patch: Partial<SourceRow>) {
    setSources((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  function updateLimit(key: number, patch: Partial<LimitRow>) {
    setLimits((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const filledSources = sources.filter((s) => s.name.trim() || s.amount.trim())
    const outSources: IncomeSource[] = []
    for (const s of filledSources) {
      const cents = parseAmountToCents(s.amount)
      if (!s.name.trim()) return setValidationError('Ponle nombre a cada ingreso.')
      if (!cents) return setValidationError(`Revisa el monto de "${s.name.trim()}".`)
      outSources.push({ name: s.name.trim(), amountCents: cents })
    }
    if (outSources.length === 0) return setValidationError('Agrega al menos un ingreso planeado.')

    const outLimits: CategoryLimit[] = []
    for (const c of fixedCategories) {
      const text = (fixedAmounts[c.id] ?? '').trim()
      if (!text) continue
      const cents = parseAmountToCents(text)
      if (!cents) return setValidationError(`Revisa el monto de ${c.icon} ${c.name}.`)
      outLimits.push({ categoryId: c.id, limitCents: cents })
    }
    for (const l of limits) {
      const cents = parseAmountToCents(l.amount)
      if (!cents) return setValidationError(`Revisa el límite de ${categoryName(l.categoryId)}.`)
      outLimits.push({ categoryId: l.categoryId, limitCents: cents })
    }

    setValidationError(null)
    save.mutate(
      { month, savingsPct, sources: outSources, limits: outLimits },
      { onSuccess: () => navigate('/presupuesto') },
    )
  }

  const error = validationError ?? (save.error ? dbErrorMessage(save.error) : null)

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <section className="card" aria-labelledby="sources-title">
        <h2 id="sources-title" className="card__title">
          Ingresos planeados
        </h2>
        <ul className="edit-list">
          {sources.map((s, i) => (
            <li key={s.key} className="edit-row">
              <input
                className="field__input edit-row__name"
                type="text"
                maxLength={40}
                placeholder="Sueldo"
                aria-label={`Nombre del ingreso ${i + 1}`}
                value={s.name}
                onChange={(e) => updateSource(s.key, { name: e.target.value })}
              />
              <input
                className="field__input edit-row__amount"
                type="text"
                inputMode="decimal"
                placeholder="$0.00"
                aria-label={`Monto mensual del ingreso ${i + 1}`}
                value={s.amount}
                onChange={(e) => updateSource(s.key, { amount: e.target.value })}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={`Quitar ingreso ${s.name.trim() || i + 1}`}
                onClick={() => setSources((rows) => rows.filter((r) => r.key !== s.key))}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="button button--link"
          onClick={() => setSources((rows) => [...rows, { key: nextKey++, name: '', amount: '' }])}
        >
          + Agregar ingreso
        </button>
      </section>

      <section className="card" aria-labelledby="savings-edit-title">
        <h2 id="savings-edit-title" className="card__title">
          Ahorro
        </h2>
        <label className="field">
          <span className="field__label">
            {savingsPct} % de tus ingresos · {formatCents(plan.savingsGoalCents)}
          </span>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={savingsPct}
            aria-label="Porcentaje de ahorro"
            aria-valuetext={`${savingsPct} %`}
            onChange={(e) => setSavingsPct(Number(e.target.value))}
          />
        </label>
        <dl className="summary">
          <div>
            <dt>Ingresos</dt>
            <dd>{formatCents(plan.plannedIncomeCents)}</dd>
          </div>
          <div>
            <dt>Ahorro</dt>
            <dd>{formatCents(plan.savingsGoalCents)}</dd>
          </div>
          <div>
            <dt>Puedes gastar</dt>
            <dd>{formatCents(plan.budgetCents)}</dd>
          </div>
        </dl>
      </section>

      <section className="card" aria-labelledby="fixed-edit-title">
        <h2 id="fixed-edit-title" className="card__title">
          Gastos fijos
        </h2>
        {fixedCategories.length === 0 ? (
          <p className="muted">
            Marca categorías como "Es gasto fijo" en Ajustes → Categorías (renta, suscripciones…)
            para apartar su monto desde el día 1.
          </p>
        ) : (
          <>
            <p className="muted">
              Cuánto pagas al mes en cada una. Se aparta de lo que puedes gastar aunque todavía no
              lo pagues.
            </p>
            <ul className="edit-list">
              {fixedCategories.map((c) => (
                <li key={c.id} className="edit-row">
                  <span className="edit-row__name">
                    {c.icon} {c.name}
                  </span>
                  <input
                    className="field__input edit-row__amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="$0.00"
                    aria-label={`Monto mensual de ${c.name}`}
                    value={fixedAmounts[c.id] ?? ''}
                    onChange={(e) =>
                      setFixedAmounts((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                  />
                </li>
              ))}
            </ul>
            <p className="budget-progress__amounts">
              {formatCents(plan.budgetCents)} − {formatCents(fixedTotal)} fijos ={' '}
              <strong>{formatCents(plan.budgetCents - fixedTotal)}</strong>{' '}
              <span className="muted">libre para lo demás</span>
            </p>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="limits-edit-title">
        <h2 id="limits-edit-title" className="card__title">
          Límites por categoría
        </h2>
        <p className="muted">
          Opcional. Te aviso al 80 % y al 100 % de lo que te costó cada categoría.
        </p>
        {limits.length > 0 && (
          <ul className="edit-list">
            {limits.map((l) => (
              <li key={l.key} className="edit-row">
                <span className="edit-row__name">{categoryName(l.categoryId)}</span>
                <input
                  className="field__input edit-row__amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="$0.00"
                  aria-label={`Límite de ${categoryName(l.categoryId)}`}
                  value={l.amount}
                  onChange={(e) => updateLimit(l.key, { amount: e.target.value })}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Quitar límite de ${categoryName(l.categoryId)}`}
                  onClick={() => setLimits((rows) => rows.filter((r) => r.key !== l.key))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        {availableCategories.length > 0 && (
          <select
            className="field__input"
            aria-label="Agregar límite a una categoría"
            value=""
            onChange={(e) => {
              const categoryId = e.target.value
              if (categoryId) {
                setLimits((rows) => [...rows, { key: nextKey++, categoryId, amount: '' }])
              }
            }}
          >
            <option value="">+ Agregar límite…</option>
            {availableCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        )}
      </section>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="button button--primary" disabled={save.isPending}>
        {save.isPending ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  )
}
