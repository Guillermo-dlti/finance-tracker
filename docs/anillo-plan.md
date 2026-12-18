# Anillo del mes en Inicio (plan)

## Contexto

El hero de Inicio ("Diciembre · te quedan", cifra grande, barra de progreso y "Te costó $X / de $Y") vive en `BudgetHero` de [HomeScreen.tsx](../src/screens/HomeScreen.tsx). Solo se usa en Inicio y siempre muestra el mes en curso. Sus números salen de `budgetTicket` ([budget.ts](../supabase/functions/_shared/budget.ts)): Te costó = `costCents`, presupuesto = `budgetCents` (Puedes gastar), por día = `perDayCents`. El texto grande sale de `homeHero` / `budgetHero`. Se reemplaza por un anillo estilo Actividad. El diseño ya se validó en un prototipo, así que este plan cubre el cómo.

**No hace falta tocar Supabase** ni cambiar ningún cálculo existente: el anillo solo lee el ticket.

## Decisiones

1. **Se reutiliza el texto actual del centro.** "Te pasaste por" / "Te quedan" y el monto salen de `budgetHero`. Queda también el caso "Con los fijos por pagar te faltan" (cuando los fijos por pagar no caben), que se ve sin el renglón de por día.
2. **Por día = `ticket.perDayCents`**: lo que queda (ya descontando los fijos por pagar) entre los días que faltan, contando hoy.
3. **"105% del presupuesto"** redondea hacia arriba cuando te pasaste (104.7 % dice 105 %, y nunca dice 100 % si ya te pasaste). En un mes pasado sin pasarte usa `percentUsed`, que redondea hacia abajo como el resto de la app.
4. **Coral solo en el anillo de Inicio.** Token nuevo `--over` (`#F2806B` oscuro, `#BF4E36` claro: 4.8:1 sobre blanco). `--danger` sigue igual para Borrar, Cerrar sesión y la pantalla Presupuesto.
5. **Meses pasados:** Inicio siempre muestra el mes en curso, así que en la app no aparece. La función pura igual lo resuelve (sin ritmo, "Ahorraste" / "Te pasaste") y queda probada.
6. **Presupuesto en 0:** anillo vacío, sin puntito ni "Vs. ritmo" ("—"), y abajo del monto "Puedes gastar $0 este mes".

## Etapas

- [x] **1. Cálculos del anillo.** `src/features/home/monthRing.ts`: fracciones de las dos vueltas, ritmo ideal (`presupuesto × día / díasDelMes`) y su fracción, vs. ritmo, porcentaje, textos del centro, de las mini tarjetas y el `aria-label`. `formatWholeCents` en `money.ts` para montos sin centavos. Pruebas de Vitest con montos inventados: dentro, 100 %, pasado, más de 200 %, día 1, último día, presupuesto 0 y mes pasado.
- [x] **2. Componente y pantalla.** Tokens del anillo y del coral en `tokens.css`; `MonthRing` (SVG `aria-hidden`, contenedor con `aria-label`); estilos; reemplaza `BudgetHero` en Inicio y su skeleton. Movimiento: llenado desde 0 en 900 ms (`--ease-card`), segunda vuelta 300 ms después; cuando cambian los datos, del valor anterior al nuevo; con movimiento reducido, sin animación. Prueba del componente.
- [ ] **3. Documentación.** "Anillo del mes" en `docs/diseno.md` (componente, tokens, Inicio, movimiento).

Un commit por etapa. Al final, `npm test` y `npm run build`, y push a `main`.
