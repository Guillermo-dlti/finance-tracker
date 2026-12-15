# Fase 4: plan del rediseño de UX/UI

## Contexto

La app funciona, pero visualmente es un prototipo: paleta teal genérica, emojis y un color por categoría, 5 pestañas (con "Por revisar" y "Gráficas") y Ajustes escondido en un engrane. `docs/diseno.md` define la nueva dirección: minimalista tipo iOS 26, monocromático con un solo acento verde olivo y modo oscuro automático. Las pantallas de `private-samples/diseno/*.dc.html` dan las medidas exactas; tienen datos reales, así que solo se usan como referencia y nada de ellas pasa a archivos versionados.

Resultado: la misma lógica, los mismos cálculos y los mismos datos, con una interfaz nueva. Excepciones que pediste: una migración que quita el índice de colores únicos y una pantalla nueva de detalle de cuenta.

Pautas que mandan sobre el skill frontend-design: docs/diseno.md gana en todo (fuente del sistema, mayúsculas pequeñas en encabezados de sección, "·" en los subtítulos). Cero riesgo estético fuera del documento.

## Avance

Al terminar una etapa se marca su casilla en el mismo commit. Para seguir en una conversación nueva: "Continúa con la siguiente etapa de docs/fase4-plan.md".

- [x] Etapa 1: Sistema de diseño y navegación
- [x] Etapa 2: Inicio + detalle de cuenta
- [x] Etapa 3: Movimientos
- [x] Etapa 4: Registro rápido
- [x] Etapa 5: Presupuesto: Resumen
- [x] Etapa 6: Presupuesto: Gráficas (skill dataviz)
- [x] Etapa 7: Por revisar
- [x] Etapa 8: Ajustes, cuentas y categorías
- [x] Etapa 9: Documentación

## Decisiones tomadas

- **Colores de categoría**: una migración nueva borra el índice `categories_expense_color_key`. Las columnas `icon` y `color` se quedan en la base de datos, pero la app deja de leerlas y escribirlas: al crear una categoría se usan los valores por defecto de la base de datos.
- **Capturas**: abro un Chromium visible con perfil propio en la carpeta temporal, inicias sesión una vez y luego tomo capturas sin ventana a 390×844 en claro y oscuro. Playwright se corre con `npx`, sin agregarlo al proyecto.
- **Cuentas en Inicio**: cada fila queda como en la referencia (crédito: "$X por pagar" y "Pagas el …"). Al tocar cualquier cuenta, sea crédito o débito, se abre una pantalla de detalle nueva: saldo; en crédito, "Al corte" y "Periodo actual"; y los movimientos de la cuenta.

## Decisiones por defecto

- Gráficas conserva los filtros de mes y cuenta (los pide `docs/proyecto.md`) como pills igual a las de Movimientos, aunque la referencia no los muestra.
- En Resumen se conservan las secciones "Límites por categoría" y "Ahorro en {año}" (no salen en la referencia, pero son funciones del MVP) con el mismo estilo de lista agrupada, después de "Ahorro del mes".
- Los fijos por pagar se siguen dibujando en la barra apilada como un segmento gris rayado, porque la lógica de `stackedBar` lo incluye. "Te pasaste" sigue siendo la única barra roja.
- "Las más usadas" del registro rápido: se cuentan las categorías de los últimos ~100 movimientos (una lectura nueva, sin tocar cálculos) y se muestran 7 chips, más la categoría elegida, más "Ver todas".
- La pantalla de Login solo se adapta a los tokens; no tiene referencia.
- "Te costó" en las gráficas usa `--cat-1` y no `--cat-2`: con `--cat-2` el validador de dataviz no distingue bien el gris del acento en la tendencia, ni con visión normal (ΔE 13 en claro y 11 en oscuro; el mínimo es 15). Con `--cat-1` queda en 29 y 25. Se usa el mismo tono en las dos gráficas para que la serie no cambie de color.

## Etapas (un commit por etapa, sin push)

Cada etapa sigue el mismo ciclo: código → `npm test` → `npm run build` → `npm run lint` → capturas claro y oscuro comparadas con la referencia → revisar el diff para que no se cuelen datos privados (montos, comercios, terminaciones o nombres de las referencias) → commit en inglés con Co-Authored-By.

### 1. Sistema de diseño y navegación
- `src/index.css`: reescribir `:root` con los tokens del documento como variables (`--bg`, `--surface`, `--text`, `--text-2`, `--separator`, `--fill`, `--accent`, `--accent-soft`, `--on-accent`, `--danger`, `--cat-1..4`, `--refunded`, glass) y el bloque `@media (prefers-color-scheme: dark)`. Escala tipográfica (50/56, 34/41, 20, 17, 15, 13, 10), `tabular-nums`, radios (16, 10/8, 18, 27, 32), márgenes de 20 px. `color-scheme: light dark`.
- Componentes base reutilizables en `src/components/`: `GroupedSection` (encabezado en mayúsculas pequeñas + tarjeta), `ListRow` (título, subtítulo y valor; separador salvo en la última fila; mínimo 44 px), `SegmentedControl`, `Chip`/`ChipGroup`, `PillButton`, `Icon` (íconos de línea, stroke 1.8, 24 px), y restyle de `ProgressBar` (6 px, acento) y `BackHeader` (título grande).
- `TabBar.tsx`: 4 pestañas (Inicio, Movimientos, Presupuesto, Ajustes), cápsula de cristal (`backdrop-filter: blur(24px) saturate(180%)` + `-webkit-`), a 16 px de los lados y 28 px + safe area del fondo, 62 px de alto. Respaldo sólido con `@media (prefers-reduced-transparency: reduce)` y `@supports not (backdrop-filter…)`. Se quita el contador de pendientes.
- `TabLayout.tsx`: botón + de 62 px con color de acento junto a la barra.
- `App.tsx`: `ajustes` pasa a ser pestaña; `por-revisar` sale de las pestañas y se abre con flecha de regreso; `graficas` redirige a `presupuesto?vista=graficas`.
- `index.html` / `vite.config.ts`: `theme-color` por esquema (claro `#F2F2F7`, oscuro `#000000`), `background_color` del manifest y `status-bar-style`.
- `Sheet.tsx`: vidrio claro, agarradera, "Cancelar" a la izquierda, radio de 32 y fondo oscurecido.
- Versionar `docs/diseno.md` en este commit.

### 2. Inicio + detalle de cuenta
- `HomeScreen.tsx`: "{Mes} · te quedan", cifra grande, "$X por día · N días restantes", barra de progreso con "Te costó $X / de $Y" (o "Te pasaste por $X" en rojo), usando `budgetTicket`. Se reemplazan la tarjeta de ingresos/balance y la barra compacta. Tarjeta "N por revisar · Llegaron de tu correo" (solo si hay pendientes) que lleva a `/por-revisar`. Cuentas: débito con "Disponible" y saldo; crédito con saldo, "por pagar" y "Pagas el {día siguiente al corte}". Recientes: 3 y "Ver todos". Sin engrane.
- Pantalla nueva `src/screens/AccountDetailScreen.tsx` (`/cuentas/:accountId`): saldo; en crédito, "Al corte (rango)" y "Periodo actual (rango)" con `creditPeriod`, `previousCreditPeriod` y `creditPeriodCharges`, que se mueven de Inicio; movimientos de la cuenta agrupados por día, con `useTransactions({ accountId })`.

### 3. Movimientos
- `TransactionsScreen.tsx`: título grande, pills de mes y cuenta, chips de tipo desplazables y lista agrupada por día ("DOMINGO 13 DIC"). Se conservan los filtros por URL (`mes`, `cuenta`, `categoria`, `tipo`) y la búsqueda.
- `TransactionRow.tsx`: sin burbuja de emoji. Descripción; debajo "Categoría · Cuenta" (transferencia: "Origen → Destino"); ingresos en acento con +, gastos con − en color de texto, transferencias en gris sin signo. Se conserva la etiqueta "Para {mes}".

### 4. Registro rápido
- `TransactionForm.tsx` + `IncomeBudgetFields.tsx`: segmentado Gasto/Ingreso/Transferencia, monto grande centrado con los centavos en gris, chips de categoría por nombre (las más usadas + "Ver todas"), filas agrupadas Cuenta/Fecha/Nota (selects y fecha nativos dentro de la fila), botón Guardar de ancho completo (54 px, radio 27). Repartir reembolso y "Cuenta para" con el mismo estilo de lista. Se quitan `--chip-color` y los emojis de los selects.

### 5. Presupuesto: Resumen
- `BudgetScreen.tsx`: título + mes + pill "Editar"; segmentado Resumen/Gráficas guardado en `?vista=`.
- Arriba: "Te quedan" grande + por día (o "Te pasaste por $X" en rojo).
- `StackedBudgetBar.tsx`: 14 px, segmentos con `--cat-1..4` por orden de gasto, separación de 2 px, pista para lo que queda, fijos por pagar rayados en gris y barra roja cuando te pasas. Cada segmento es un botón: al tocarlo se resalta en acento y debajo aparece "Categoría · $monto · N % de $Y", más "Toca la barra para ver cada categoría". Al abrir queda seleccionado el primero. Sin etiquetas dentro de la barra.
- Secciones agrupadas: Cuánto puedes gastar; Lo que llevas (con "= Te quedan" en acento); Gastos fijos; En qué se fue; Ahorro del mes (cifra, "+$X sobre tu meta" / "te faltan $X", barra, "Meta … · ingresos … − te costó …"); Límites; Ahorro en {año}.
- Gastos fijos, función pura nueva `fixedStatus(item)` en `budgetText.ts`: `pendingCents === 0 && refundedCents > 0` → "Cargado y reembolsado"; `pendingCents === 0` → "Ya cargado"; si no, "Por cargar" (con "$X de $Y" cuando va a medias); sin monto planeado → "Sin monto planeado". A la derecha va `reservedCents` (apartado), en gris si es $0. Cierra con "= Libre para lo demás".
- `SpendingList.tsx`: filas con nombre, monto, barrita gris de 4 px proporcional y nota "Gastaste $X · te reembolsaron $Y" si hubo reembolso. Se conservan el enlace a Movimientos filtrado, "Otras" desplegable y la línea "Reembolsos sin asignar".
- `BudgetEditScreen.tsx`: mismo lenguaje (listas agrupadas, slider de ahorro con el acento), sin emojis.

### 6. Presupuesto: Gráficas (skill dataviz)
- `ChartsScreen.tsx` se convierte en `BudgetCharts`, que se muestra dentro de Presupuesto: pills de mes y cuenta, chips Te costó / Gastaste / Reembolsos, secciones "Por categoría" y "Últimos 6 meses", y la cuenta del mes debajo.
- `CategoryBars.tsx`: barras de 8 px; te costó en `--cat-2`, reembolsado en `--refunded`, "Sin asignar" igual. Leyenda de 2 claves; el texto siempre en las tintas de texto.
- `TrendChart.tsx`: barras agrupadas, ingresos en acento y te costó en `--cat-2`, línea base gris y extremos de 3 px redondeados. Tocar un mes lo selecciona y muestra sus montos debajo (ya existe; no hay tooltip flotante). Leyenda y `aria-label` por mes.
- Checklist de dataviz: un solo eje, nada de números en cada barra de la tendencia, leyenda con ≥ 2 series, identidad nunca solo por color (el texto acompaña) y modo oscuro con sus propios grises. Contraste de los grises y el acento contra la superficie con `validate_palette.js --mode light/dark`, usado como chequeo de contraste: es una paleta acromática a propósito, así que se esperan advertencias de croma o de distinción CVD; la distinción va por orden, texto y selección.

### 7. Por revisar
- `ReviewScreen.tsx`, `ReviewCard.tsx`, `ImportErrorItem.tsx`: pantalla con regreso a Inicio, tarjetas agrupadas, chips de categoría sin emoji, Confirmar como botón de acento y Descartar como texto. "Ver correos ignorados" al final. Misma lógica.

### 8. Ajustes, cuentas y categorías
- `SettingsScreen.tsx`: título grande, lista agrupada (Cuentas, Categorías, Presupuesto del mes → `/presupuesto/editar`) y sección de sesión con el correo y "Cerrar sesión" en rojo. Sin flecha de regreso, porque ya es pestaña.
- `AccountsScreen.tsx`, `AccountFormScreen.tsx`: listas agrupadas y formularios en filas.
- `CategoriesScreen.tsx`: se quitan los selectores de emoji y de color, y la validación de color; la fila muestra solo el nombre, con "Fija" o "Reembolso" como subtítulo.
- Datos: `CategoryInput` sin `icon`/`color`, `src/data/categories.ts` sin `icon.trim()` y el mensaje del índice fuera de `src/lib/dbErrors.ts`. Se borran `src/lib/palette.ts` y `palette.test.ts`, que ya no se usan.
- Migración nueva `supabase/migrations/<ts>_drop_expense_color_key.sql`: `drop index if exists public.categories_expense_color_key;` (las columnas se quedan). `supabase/tests/database/expense_colors.test.sql` pasa a verificar que dos categorías activas pueden compartir color. Corro `db push --dry-run`; **antes de `db push --remote` y de `supabase test db --remote` te pido confirmación** porque es producción. `npm run db:types` (no debería cambiar nada).

### 9. Documentación
- `docs/proyecto.md`: el párrafo de la paleta de 16 colores pasa a decir "las categorías se distinguen por nombre". Gastos fijos: "Ya cargado / Por cargar / Cargado y reembolsado". Se actualizan la descripción de la barra (grises, tocar un segmento), el ticket de ejemplo sin emojis, Pantallas (4 pestañas + "+", Gráficas dentro de Presupuesto, Por revisar desde Inicio, Ajustes como pestaña, detalle de cuenta) y el Resumen de Inicio.
- `docs/diseno.md`: se agrega el detalle de cuenta.

## Pruebas que cambian

- `StackedBudgetBar.test.tsx`: grises por orden, sin emojis ni nombres dentro, selección al tocar y texto de abajo.
- `SpendingList.test.tsx`, `CategoryBars.test.tsx`: sin emojis ni swatches; texto "Gastaste $X · te reembolsaron $Y".
- `CategoryForm.test.tsx`: se reescribe; no hay selectores, y guardar manda nombre, tipo y banderas, sin icon ni color.
- `TransactionForm.test.tsx`, `TransactionsScreen.test.tsx`, `ReviewCard.test.tsx`: textos y roles nuevos (radios de tipo, chips "Ver todas").
- Nuevas: `fixedStatus` (los 4 estados), TabBar (4 pestañas, sin "Por revisar"), redirección de `/graficas`.
- Las pruebas de cálculo (`lib/budget.test.ts`, `balances`, `dates`, `money`) no se tocan: si alguna falla, cambié lógica sin querer.

## Verificación

- En cada etapa: `npm test`, `npm run build` y `npm run lint` en verde.
- Capturas: script de Playwright en la carpeta temporal (`npx playwright` con la versión del Chromium 1243 en caché), contexto persistente; la primera vez se abre visible para que inicies sesión. Luego `viewport 390×844`, `deviceScaleFactor 3`, `colorScheme` light/dark, pantalla visible y página completa de cada ruta: `/`, `/movimientos`, hoja de registro, `/presupuesto`, `?vista=graficas`, `/por-revisar`, `/ajustes` y subpantallas, `/cuentas/:id`. También capturo las referencias `.dc.html`. Si no se dibujan solas (llevan `{{accent}}` y les falta `support.js`), comparo contra las medidas de su markup. Las capturas se quedan solo en la carpeta temporal.
- Respaldo de cristal: una captura con `reducedTransparency`/CSS forzado para ver el fondo sólido.
- Al final: lista de commits y un resumen para que lo revises en el iPhone. Sin push.
