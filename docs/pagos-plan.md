# Plan: un pago para varias deudas, con sobrante

Un solo depósito de una persona puede pagar varias deudas, de distinto tipo, y traer dinero de más.

## Lo que ya existía

- **"Te pagó"** (detalle de persona) abre el registro como ingreso con esa persona elegida. El monto se reparte solo de la deuda más vieja a la más nueva y la última puede quedar a medias. Un movimiento **ya podía pagar varias deudas** (`debt_payments`), pero solo **de una misma clase**: o gastos compartidos y préstamos, o deudas sin movimiento.
- **"¿Es el pago de…?"** (Por revisar) sugiere por remitente recordado, por el pendiente exacto de una deuda o por el total de una clase. "Sí, ligar" lo confirma con un toque. Sin sugerencia no había forma de ligarlo desde ahí.
- **Reglas:** la parte de un gasto entra como reembolso repartido a su categoría; la deuda sin movimiento va a "Cobro de deuda", fuera del presupuesto.

Lo que faltaba: mezclar clases, elegir la categoría del sobrante (se quedaba como reembolso "Sin asignar" o en "Cobro de deuda"), ajustar el reparto a mano y abrir el flujo desde cualquier ingreso por revisar.

## Decisiones

- **Sigue siendo un movimiento.** Columna nueva `transactions.income_parts`: `[{category_id, amount_cents, budget_month?}]`, las partes de un ingreso que cuentan en otra categoría que la suya. La categoría del movimiento cubre el resto.
  - Categoría principal: la de reembolso si alguna parte es reembolso; si no, "Cobro de deuda".
  - Partes: "Cobro de deuda" cuando se mezclan clases, y el sobrante en su categoría de ingreso.
  - Si el sobrante es reembolso, no es una parte: se queda en la categoría principal, con el "Repartir reembolso" de siempre.
- **La base valida:** cada parte es de una categoría de ingreso propia, distinta, positiva y suman menos que el movimiento; los pagos de gastos caben en la parte de reembolso, y la parte de "Cobro de deuda" es exactamente lo que pagan las deudas sin movimiento.
- **`monthly_totals`** cuenta cada parte con las reglas de su categoría. Sin partes da lo mismo que hoy.
- **Mes:** el reembolso conserva "Cuenta para". El sobrante tiene el suyo, con las opciones de un ingreso (en los últimos 5 días del mes, lo automático es el mes siguiente).
- **Reparto:** automático, de la más vieja a la más nueva. Lo que se escribe a mano se respeta y lo demás se acomoda; una deuda desmarcada no recibe nada. El sobrante es siempre monto − deudas, así que la suma cuadra. No se guarda si una deuda recibe más de lo pendiente o el reparto pasa del monto.
- **Sobrante por defecto:** "Otros ingresos" (o una categoría que se llame "Ingreso"); si no existe, hay que elegirla.
- **Por revisar:** todo ingreso muestra "Es un pago de una persona" si alguien te debe. Con remitente recordado llega con la persona puesta. "Sí, ligar" sigue siendo un toque si no sobra nada; si sobra, abre el reparto.
- **Lo que tú debes** ("Le pagaste") no cambia.
- `save_transaction` recibe las partes en un argumento nuevo que la app solo manda si las hay. Mientras la migración no esté aplicada, lo de siempre funciona y un pago con partes da error en lugar de guardarse mal.

## Etapas (un commit cada una)

- [x] **1. Plan.** Este documento.
- [x] **2. Base de datos.** Migración `income_parts`, pgTAP y resumen semanal de `notify`.
- [x] **3. Cálculo del reparto.** Funciones puras con pruebas.
- [x] **4. "Te pagó".** Reparto editable y sobrante en el registro.
- [ ] **5. Por revisar.** "Es un pago de una persona" y la sugerencia.
- [ ] **6. Documentación.**

Al final: `npm test`, `npm run build` y push a `main`. Aplicar la migración y publicar `notify` van con confirmación, como en las fases anteriores.
