# Fase 7: cuentas con personas (plan)

## Contexto

Hoy Stack no sabe quién te debe ni a quién le debes. Si pagas una cena compartida, el gasto completo cuenta en tu presupuesto y, cuando te pagan, el depósito entra como reembolso sin ligar y no queda registro de lo pendiente. La Fase 7 agrega personas, deudas en los dos sentidos, pagos parciales y la sugerencia "¿Es el pago de {nombre}?" en Por revisar. Todo esto respeta las reglas de presupuesto que ya existen: los reembolsos cuentan en el mes del pago, se reparten con `refund_splits` y solo cuentan los movimientos confirmados.

Mismo método que las fases 4 a 6: el plan va en `docs/fase7-plan.md` con casillas, hay un commit por etapa que marca su casilla y no se hace push hasta que lo revises. Las migraciones van con `db push --dry-run` y tu confirmación, y las pgTAP con el método sin Docker (con confirmación). Se respeta `docs/diseno.md`: sin emojis, listas agrupadas y gestos.

Para seguir en una conversación nueva: "Continúa con la siguiente etapa de docs/fase7-plan.md".

## Reglas de presupuesto

| Caso | Al anotarlo | Al pagarse |
| --- | --- | --- |
| **Gasto compartido** (una persona te debe parte de una cena) | El gasto cuenta completo en su categoría | El pago entra como reembolso (categoría "Reembolso") con `refund_splits` a la categoría del gasto por lo que cubre. Baja "Te costó" en el mes del pago (o el anterior, con "Cuenta para"). |
| **Préstamo que haces** | Un gasto en la categoría nueva **Préstamos**, con la persona debiendo el monto completo | Un reembolso con split a Préstamos. Si te pagan todo, se anula. |
| **Lo que tú debes** | Queda pendiente y no toca el presupuesto. Al anotarla se pregunta "¿Qué fue?", con dos opciones obligatorias: **"Un gasto mío"** (pide una categoría de gasto) o **"Me prestaron dinero"**. | "Un gasto mío": el pago es un gasto en esa categoría y cuenta. "Me prestaron dinero": el pago va a "Pago de deuda" y no cuenta. |
| **Deuda sin movimiento** (propuesta) | Se anota con persona, monto, fecha y descripción, sin gasto ligado. No toca el presupuesto. | El pago va a una categoría de sistema que **no cuenta en el presupuesto**: "Cobro de deuda" (ingreso) si te pagan, "Pago de deuda" (gasto) si pagas tú. Mueve el saldo de la cuenta pero no es ingreso, ni reembolso, ni gasto. |

Por qué así la deuda sin movimiento: su origen nunca pasó por el presupuesto (un préstamo de antes de usar la app, o dinero que te prestaron). Si el pago contara como ingreso, inflaría el ahorro. Si contara como reembolso "Sin asignar", bajaría "Te costó" sin ningún gasto detrás. Con una categoría propia se ve en Movimientos como "Cobro de deuda", así que no hay un reembolso que misteriosamente no cuenta, y `monthly_totals` la excluye con una sola condición.

"Me prestaron dinero" se trata igual: su pago va a "Pago de deuda". En la base de datos, una deuda `i_owe` lleva `i_owe_kind` (`expense` | `borrowed`). Con `expense` la categoría es obligatoria y con `borrowed` no lleva categoría; un check lo valida.

Otras reglas:
- **Una clase por pago.** Un movimiento de pago liga deudas de un solo tipo: o con gasto ligado (reembolso), o sin movimiento (cobro o pago de deuda), o lo que tú debes. La base de datos lo valida. Si un SPEI cubriera dos clases (caso raro), se liga a una y la otra se salda con otro movimiento.
- Solo se ligan movimientos confirmados.
- No se compensan automáticamente lo que una persona te debe y lo que tú le debes: el saldo neto se muestra, pero cada deuda se salda con su propio pago.

## Decisiones (dime si alguna no te sirve)

- **Categorías de sistema** con una columna `categories.role`:
  - `loans`: "Préstamos", de gasto.
  - `debt_settlement`: "Cobro de deuda" (ingreso) y "Pago de deuda" (gasto).
  - Es única por usuario y tipo. La app las encuentra por `role`, no por nombre, así que renombrarlas no rompe nada. No pueden ser reembolso ni fijas.
  - Se crean en `create_default_categories` y, para los usuarios que ya existen, en la migración. Si ya tienes una categoría llamada "Préstamos", se le pone el rol en lugar de duplicarla.
  - En Categorías llevan la nota "No cuenta en el presupuesto" o "Para lo que prestas".
- **Guardar movimiento y deudas en una sola escritura:** RPC `save_transaction(p_id, p_tx jsonb, p_shares jsonb, p_payments jsonb)`, `security invoker` (aplica RLS).
  - Inserta o actualiza el movimiento (solo las columnas que hoy escribe la app).
  - Sincroniza lo que la gente te debe de ese gasto y los pagos que hace ese movimiento.
  - Recuerda el remitente si la app lo pide (`p_remember_sender`, el interruptor "Recordar esta cuenta"), en lugar de la persona que tuviera.
  - Las sumas se validan con constraint triggers diferidos, así que bajar el monto y las partes en la misma escritura funciona.
  - El formulario y Por revisar la usan solo cuando el movimiento tiene o tuvo deudas o pagos. Lo demás sigue por el camino actual, que ya está probado.
- **Borrado:**
  - Si borras un pago, el vínculo se borra (cascada) y la deuda vuelve a abrirse.
  - Un gasto cuyas deudas ya tienen pagos no se puede borrar: "Este gasto tiene pagos ligados; quítalos primero". Si no tienen pagos, sus deudas se borran con él.
  - Una persona no se borra: se archiva, igual que las cuentas.
- **Remitente recordado:** cuando ligas un movimiento con `merchant` a una persona, el interruptor "Recordar esta cuenta para {persona}" decide si se guarda `lower(trim(merchant)) → persona`, en lugar de la persona que tuviera. Viene encendido, salvo que el remitente ya esté recordado para otra persona o tenga movimientos confirmados que no son pagos de deudas (como una mesada): entonces viene apagado, con una nota que lo explica. No aparece si el remitente ya es de esa persona, ni al editar un movimiento que ya pagaba deudas. En Editar persona, "Remitentes recordados" permite olvidar uno, para corregir un error.
- **Sugerencia en Por revisar** (función pura, con pruebas):
  - Un ingreso por revisar coincide si su remitente está recordado para una persona con deudas abiertas que te deben, o si su monto es igual a lo pendiente de una deuda abierta o al total que te debe una persona.
  - También aplica a gastos (transferencias enviadas) contra lo que tú debes, solo por monto o por remitente recordado.
  - Un toque en "Sí, ligar" confirma el movimiento, reparte el pago entre las deudas abiertas de esa persona (de la más vieja a la más nueva, dentro de una sola clase), pone la categoría y los `refund_splits` que tocan y recuerda el remitente si el interruptor "Recordar esta cuenta" está encendido. "No" quita la sugerencia de esa tarjeta.
  - "Confirmar todos" se salta las tarjetas con una sugerencia sin contestar, igual que los posibles duplicados.
- **import-email:** la categoría sugerida ignora los movimientos anteriores que fueron pagos de deudas. Si no, el siguiente SPEI de esa persona llegaría con el reparto del pago anterior ya puesto. Hay que volver a publicar la función, con tu confirmación.
- **notify:** el resumen semanal deja fuera las categorías `debt_settlement`, igual que `monthly_totals`. Hay que volver a publicarla.
- **Fuera de esta fase:** agregar deudas desde Por revisar a un gasto importado (se hace después de confirmarlo, editándolo en Movimientos), condonar deudas (se edita el monto o se borra), compensar automáticamente lo que se deben dos personas, y avisos push de deudas.

## Modelo de datos (una migración, `<ts>_people_and_debts.sql`)

- `categories.role text` (`loans` | `debt_settlement` | null): con checks y un índice único `(user_id, kind, role)`. Además, `create_default_categories` actualizada y un backfill para los usuarios que ya existen.
- `people`: id, user_id, name (1–80 caracteres, única por usuario), archived, created_at y updated_at. Lleva `unique (id, user_id)` para las llaves compuestas.
- `person_senders`: user_id, sender_key, person_id y created_at. PK `(user_id, sender_key)`; se borra en cascada con la persona.
- `debts`:
  - Columnas: id, user_id, person_id, direction (`owed_to_me` | `i_owe`), amount_cents > 0, description (hasta 200 caracteres), occurred_on, transaction_id, category_id, created_at y updated_at.
  - `transaction_id` solo en `owed_to_me` y apunta a un gasto confirmado. `category_id` solo en `i_owe` y es de gasto, sin rol `debt_settlement`.
  - Única `(transaction_id, person_id)`.
  - Lo que deben todas las personas de un gasto no puede pasar del monto del gasto, y una deuda no puede bajar de lo ya pagado. Las dos sumas se validan con triggers diferidos.
- `debt_payments`:
  - Columnas: id, user_id, debt_id (restrict), transaction_id (cascade), amount_cents > 0 y created_at. Única `(debt_id, transaction_id)`.
  - Validaciones con triggers:
    - el movimiento está confirmado;
    - su tipo va con la dirección (te deben → ingreso, tú debes → gasto);
    - su clase va con la de la deuda (reembolso / `debt_settlement` / gasto no de sistema);
    - lo pagado a una deuda no pasa de su monto;
    - lo que liga un movimiento no pasa del monto del movimiento.
- **Triggers en `transactions`:**
  - Un gasto con deudas no cambia de tipo, no deja de estar confirmado y no baja de lo que suman sus partes.
  - Un movimiento con pagos tampoco cambia de tipo ni de estado.
  - El borrado se rechaza si hay deudas pagadas. Se permite cuando se borra el usuario completo, con el mismo patrón que `categories_prevent_delete_in_refund_splits`.
- **Vistas** (`security_invoker`):
  - `debt_balances`: la deuda más paid_cents y pending_cents.
  - `person_balances`: person_id, owed_to_me_cents e i_owe_cents pendientes.
- **`monthly_totals`** se vuelve a crear igual, con una condición más: deja fuera las categorías `debt_settlement`.
- **RPC `save_transaction`**, descrita arriba.
- RLS en todas las tablas: el dueño lee y escribe. `anon` no tiene acceso.

## Autorización (aprobada)

- Aplicar la migración después de un dry-run que muestre solo la de esta fase. Si sale otra, me detengo y te pregunto.
- Correr las pgTAP sin Docker contra el proyecto.
- Publicar `import-email` y `notify`.
- Sin push hasta que lo revises.

## Avance

- [x] Etapa 1: Migración de personas, deudas y pagos (probada en producción dentro de una transacción con rollback: 55/55 nuevas y todas las pgTAP anteriores en verde. Aplicada con `db push --remote` después de un dry-run que solo mostró esta migración; luego las pgTAP sin Docker contra el esquema real: 56/56 nuevas y 86/86 anteriores. Tipos regenerados con `npm run db:types`)
- [x] Etapa 2: Lógica pura y datos
- [x] Etapa 3: Pantallas de Personas (los botones "Le presté" y "Registrar pago" se agregan en la etapa 4, junto con el prellenado del registro rápido)
- [x] Etapa 4: Deudas y pagos en el registro de movimientos (incluye un ajuste a la migración, que aún no se aplica: `save_transaction` quita las partes y los pagos que ya no van antes de escribir el movimiento, para que un gasto que deja de ser compartido pueda cambiar de tipo en el mismo guardado; 56/56 con rollback. En Personas, "Registrar pago" quedó como "Te pagó" y "Le pagaste", según lo que haya pendiente)
- [x] Etapa 5: Sugerencia en Por revisar, import-email y notify (`import-email` y `notify` publicadas después de aplicar la migración, porque leen `debt_payments` y `categories.role`)
- [x] Etapa 6: Documentación (`proyecto.md` y `diseno.md`. **Pendiente:** las capturas en claro y oscuro, que necesitan la migración aplicada y datos de prueba en la app; se toman con el método de la fase 4 y se quedan fuera del repo)

## Etapas (un commit por etapa, sin push)

Ciclo de cada etapa: código → `npm test` → `npm run build` → `npm run lint` → revisar en el diff que no haya datos privados (nombres y montos de prueba inventados) → commit en inglés con Co-Authored-By.

### 1. Migración de personas, deudas y pagos
- Guardar este plan en `docs/fase7-plan.md`.
- La migración descrita arriba.
- `supabase/tests/database/people_debts.test.sql`, con usuarios y nombres inventados. Prueba:
  - RLS en las 4 tablas y las 2 vistas, entre dos usuarios;
  - las categorías de sistema para usuarios nuevos y el backfill (un "Préstamos" que ya existía recibe el rol y no se duplica);
  - partes que pasan del gasto, que van a un gasto por revisar o que van a un ingreso;
  - un pago de más, un pago con el tipo o la clase equivocados, y un pago que liga más que el movimiento;
  - pagos parciales que dan el pendiente correcto en `debt_balances` y `person_balances`;
  - el borrado de un gasto con deudas pagadas (rechazado) y sin pagar (cascada), y el borrado de un pago (la deuda se reabre);
  - un cambio de tipo o de estado rechazado;
  - `i_owe_kind`: obligatorio en `i_owe`; `expense` sin categoría y `borrowed` con categoría se rechazan; el pago de una `expense` debe ir a un gasto que no sea de sistema y el de una `borrowed` a "Pago de deuda";
  - que `monthly_totals` excluya "Cobro de deuda" y "Pago de deuda", y que un pago de préstamo anule Préstamos en el mes del pago;
  - `save_transaction`: alta y edición con partes y pagos en una escritura, bajar el monto y las partes juntos, el remitente que se recuerda una sola vez, y que no se pueda escribir en filas de otro usuario.
- Las sumas se validan con triggers diferidos, que en una prueba con rollback nunca se dispararían: cada operación que las toca va dentro de `pg_temp.run(sql)`, que ejecuta y luego hace `set constraints all immediate`.
- `db push --remote --dry-run` → **tu confirmación** → `db push --remote` → pgTAP sin Docker (copia temporal, **con tu confirmación**) → `npm run db:types` → `src/lib/types.ts` (`Person`, `Debt`, `DebtPayment`, `DebtBalance`, `CategoryRole`).

### 2. Lógica pura y datos
- `src/features/people/debts.ts`, con pruebas:
  - `debtClass(debt, categories)`: `refund` | `settlement` | `i_owe`.
  - `allocatePayment(amount, openDebts)`: de la más vieja a la más nueva, dentro de una clase.
  - `paymentFields(allocation, categories, existingSplits)`: la categoría (Reembolso, Cobro de deuda, Pago de deuda o la de la deuda) y los `refund_splits` ya combinados con los que hubiera, sumando por categoría.
  - `splitEqually(total, n)`: dividir entre tú y n personas; los centavos que sobran van a ti.
  - `personSummary(balances)`: "Te debe $X", "Le debes $X", "Están a mano", y "Te debe $X · le debes $Y" cuando hay de los dos.
  - `paymentSuggestion(tx, openDebts, senders, people)`, para la etapa 5.
- `src/data/people.ts`, con React Query:
  - personas, saldos, deudas de una persona con sus pagos, deudas y pagos de un movimiento, y remitentes;
  - mutaciones de persona y deuda;
  - `useSaveTransactionWithDebts` (RPC), que invalida transacciones, saldos, presupuesto y personas.
- Pruebas: casos de orilla del reparto (pago exacto, de más, parcial, varias deudas, clases mezcladas) y combinación de splits.

### 3. Pantallas de Personas
- **Más:** sección nueva "Cuentas con personas", con la fila "Personas" y a la derecha "Te deben $X" (y "Le debes $Y" abajo si hay).
- **`/mas/personas`** (‹ Más):
  - botón "Nueva persona";
  - resumen "Te deben $X · Le debes $Y";
  - lista agrupada de activas: nombre, debajo su saldo, y chevron;
  - sección "Archivadas".
  - Skeletons y deslizar para recargar, como las demás.
- **`/mas/personas/:id`** (‹ Personas, "Editar"):
  - cifra grande con el saldo ("Te debe", "Le debes" o "Están a mano");
  - acciones "Anotar deuda", "Le presté" y "Registrar pago";
  - secciones "Te debe" y "Le debes": cada deuda abierta con descripción · fecha a la izquierda, lo pendiente a la derecha y "Pagado $X de $Y" debajo, con barra de progreso de 6 px;
  - "Saldadas", plegada.
  - Tocar una deuda abre una hoja con el monto, lo pagado, lo pendiente, los pagos (fecha, cuenta y monto; cada uno abre su movimiento), "Ver gasto original", Editar y "Borrar deuda" (mantener presionado; desactivado si tiene pagos).
- **Hoja "Anotar deuda":**
  - segmentado "Te debe" / "Le debes";
  - monto con el teclado numérico propio;
  - descripción y fecha;
  - en "Le debes", "¿Qué fue?" con "Un gasto mío" (aparece el selector de categoría, obligatorio) o "Me prestaron dinero". No hay opción elegida al abrir, y Guardar no deja seguir sin elegir: "Elige qué fue: un gasto tuyo o dinero que te prestaron";
  - debajo, una nota con lo que pasará en el presupuesto según lo elegido:
    - "Un gasto mío": "Cuando le pagues, el pago cuenta como gasto en {categoría}";
    - "Me prestaron dinero": "Cuando le pagues, el pago no cuenta en tu presupuesto";
    - "Te debe" sin gasto: "Cuando te pague, el cobro no cuenta como ingreso".
- **"Le presté"** abre el registro rápido como gasto en Préstamos con la persona debiendo el total. **"Registrar pago"** lo abre como ingreso (o gasto, si tú le debes) con la persona ya elegida en "Pago de deuda". Esto se termina de conectar en la etapa 4.
- **Editar / Nueva persona:** nombre, "Remitentes recordados" (deslizar o "Olvidar") y "Archivar" / "Desarchivar".
- **Categorías:** la nota de las categorías de sistema y sin interruptores de reembolso ni fija en ellas.
- Rutas en `App.tsx` y pruebas de pantalla: lista, saldo, deudas abiertas con pagado y pendiente, anotar, archivar y olvidar remitente. En "Le debes": sin elegir "¿Qué fue?" no guarda; "Un gasto mío" sin categoría no guarda; cada opción muestra su nota y guarda el `i_owe_kind` correcto.

### 4. Deudas y pagos en el registro de movimientos
- **`TransactionForm`, en gastos:** sección "¿Alguien te debe parte?", con el mismo estilo de filas que "Repartir reembolso".
  - Cada fila lleva persona (selector), monto y quitar. Abajo van "+ Agregar persona" y "Dividir en partes iguales" (entre tú y las personas elegidas).
  - Pie: "Te toca $X. El gasto cuenta completo hasta que te paguen."
  - Al editar, una parte con pagos muestra "Pagado $X" y no se puede quitar ni bajar de lo pagado.
- **`TransactionForm`, en ingresos y gastos:** sección "Pago de deuda".
  - Se elige persona y monto (por defecto, el del movimiento hasta lo pendiente), y se ve cómo se reparte entre sus deudas abiertas.
  - Al elegir, se ponen solas la categoría y los `refund_splits`. "Repartir reembolso" las muestra y siguen editables. La categoría queda bloqueada a la clase que corresponde, con una nota.
- **Guardado:** por la RPC cuando hay partes o pagos (o los hubo). Los errores de la base llevan su texto en `dbErrors.ts`.
- **Borrar** un gasto con pagos ligados, desde la hoja o deslizando: el mensaje claro y la fila vuelve. Hay que revisar cómo maneja `UndoDelete` un error al borrar.
- `TransactionSheetProvider`: `open({ prefill })` para "Le presté" y "Registrar pago".
- Pruebas de formulario: dividir, partes con pago, reparto del pago, combinación con el reparto manual, el prellenado y el error al borrar.

### 5. Sugerencia en Por revisar, import-email y notify
- **`ReviewCard`:** si `paymentSuggestion` encuentra una coincidencia, aparece arriba "¿Es el pago de {nombre}? · $500 de $800 pendientes", con "Sí, ligar" (acción principal) y "No".
  - "Sí, ligar" confirma por la RPC con el reparto y la categoría, y recuerda el remitente según el interruptor "Recordar esta cuenta" de la sugerencia. Deslizar a la derecha confirma sin ligar, como hoy.
  - `confirmAll.ts` se salta las tarjetas con una sugerencia sin contestar.
- `src/data/review.ts` carga las deudas abiertas y los remitentes junto con lo pendiente.
- **import-email:** `suggest()` ignora los movimientos anteriores que tienen `debt_payments` (con un embed en el select). Lleva prueba con el lector falso, si ya hay un arnés; si no, en la función pura de selección.
- **notify:** `jobs.ts` deja fuera las categorías `debt_settlement` del resumen semanal. Lleva prueba.
- Publicar `import-email` y `notify` con `--no-verify-jwt`, **con tu confirmación**.
- Pruebas: la sugerencia por remitente, por monto exacto y por total de la persona; sin deudas abiertas; "Sí, ligar"; "No"; Confirmar todos.

### 6. Documentación
- `docs/proyecto.md`:
  - la Fase 7 en las fases;
  - el alcance ("Cuentas con personas");
  - las reglas de cálculo (tabla de arriba y categorías de sistema);
  - el modelo de datos (las 4 tablas nuevas, `role`, las vistas y la RPC);
  - las pantallas (Personas, Detalle de persona) y Más;
  - "Compartir la app con otras personas" sigue fuera de alcance, con la aclaración de que Personas no son usuarios.
- `docs/diseno.md`: Personas, el detalle con barras de lo pagado, la sugerencia en la tarjeta de Por revisar y las secciones nuevas del registro rápido.
- Capturas en claro y oscuro a 390×844 (método de la memoria de la fase 4) de Personas, el detalle, el registro con "¿Alguien te debe parte?" y la tarjeta con la sugerencia, con datos inventados.

## Verificación

- En cada etapa, `npm test`, `npm run build` y `npm run lint` en verde. Las pruebas de presupuesto que ya existen no cambian.
- pgTAP de la migración con el método sin Docker, sin dejar datos.
- De punta a punta, en la app con datos inventados (y borrados después):
  1. Cena de $900 dividida con una persona de prueba ($300) → el presupuesto sube $900 y te debe $300.
  2. SPEI de prueba con `npm run import:test` del fixture `spei-in` por $200 → aparece "¿Es el pago de {nombre}?" → "Sí, ligar" → te debe $100, y "Te costó" de Comida baja $200 en el mes del pago.
  3. Préstamo de $1,000 → Préstamos sube $1,000; el pago completo lo anula.
  4. "Le debes $250" sin categoría → no toca el presupuesto; pagarlo en efectivo va a "Pago de deuda" y no cambia "Te costó".
  5. El siguiente SPEI del mismo remitente se sugiere por remitente aunque el monto sea otro.
- Al final: la lista de commits y los pasos pendientes. Sin push.
