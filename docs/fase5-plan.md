# Fase 5: interacción y pulido (plan)

## Contexto

La Fase 4 dejó la interfaz nueva (iOS 26, gris + verde olivo). La Fase 5 la hace sentir nativa: la pestaña Ajustes pasa a ser "Más", el registro rápido usa un teclado numérico propio, las categorías se eligen en una hoja tipo selector de iOS, el ahorro del año pasa a una línea en Resumen y una gráfica en Gráficas, y se suman deslizar para recargar, gestos en las filas, selección múltiple, skeletons y vidrio más cercano a iOS 26.

Mismo método que la Fase 4: al aprobarse, este plan se guarda en `docs/fase5-plan.md` con casillas (va en el commit de la etapa 1). Hay un commit por etapa, que marca su casilla, y no hay push hasta que lo revises. `docs/diseno.md` manda sobre el skill frontend-design, y el skill dataviz se usa en la gráfica de ahorro.

Límites: no cambia ninguna lógica ni ningún cálculo. Las únicas acciones nuevas son la selección múltiple, "Confirmar todos" y el borrado con deshacer, y las tres usan las mutaciones que ya existen (`useSaveTransaction`, `useDeleteTransaction`, `useConfirmReview`, `useDiscardReview`). No hay migraciones. Todas las animaciones se apagan con `prefers-reduced-motion: reduce`. Los gestos siempre tienen un botón equivalente para quien no los use.

## Decisiones tomadas

- **Gmail separado**: Por revisar queda solo con los movimientos importados, y su contador son los pendientes. "Correos de Gmail" es una pantalla nueva con los correos no reconocidos y los ignorados; su contador son los no reconocidos sin resolver.
- **Borrar al deslizar**: un deslizamiento completo hacia la izquierda en Movimientos (o tocar el botón "Borrar" que aparece) quita la fila al momento y muestra abajo el aviso "Movimiento borrado · Deshacer" durante 5 s. El borrado real (`useDeleteTransaction`) se hace cuando el aviso desaparece, y "Deshacer" regresa la fila. Si la app pasa a segundo plano (`visibilitychange` → hidden), el borrado pendiente se hace en ese momento, para que no se pierda. Mantener presionado (~0.6 s, el botón se llena mientras lo sostienes) solo se usa en "Borrar movimiento" de la hoja de edición y en el borrado múltiple. Se quita `window.confirm`.

## Decisiones por defecto (dime si alguna no te sirve)

- **Rutas**: la pestaña "Más" vive en `/mas`; `/mas/cuentas`, `/mas/categorias` y `/mas/correos` (la nueva). `/ajustes/*` redirige a `/mas/*`. Por revisar sigue en `/por-revisar` y su botón de regreso va a la pantalla de origen (Inicio o Más).
- **Espacio para funciones futuras**: una sección "Próximamente" con una fila en gris, "Aquí aparecerán nuevas funciones", sin nombrar funciones de fases siguientes.
- **Recientes del selector de categorías**: las 5 categorías distintas usadas más recientemente, sacadas de la lectura que ya existe `useRecentCategoryIds`. Debajo van todas en orden alfabético (en los filtros, agrupadas en Gastos e Ingresos, con "Todas las categorías" al inicio). La elegida lleva palomita.
- **Teclado numérico**: máximo 9 dígitos antes del punto y 2 después; no se acepta un segundo punto; el 0 inicial se reemplaza. Una tecla inválida hace temblar el monto y no lo cambia. El teclado físico también funciona (para escritorio y pruebas). Se usa solo en el registro rápido; el campo de monto de Por revisar no cambia.
- **Deslizar a la derecha en Por revisar** sin categoría o sin monto: la fila regresa con un temblor y aparece "Elige una categoría" o "Escribe el monto". Al deslizar a la izquierda se descarta sin preguntar, igual que hoy con el botón.
- **Confirmar todos**: solo cuenta los movimientos que tienen monto y categoría (las transferencias no necesitan categoría) y que no están marcados como posible duplicado. Usa los valores que muestra cada tarjeta, editados o no (cambio pedido en la revisión; antes usaba los campos guardados). El botón dice "Confirmar todos (N)".
- **Cambiar categoría en lote**: solo se activa si todos los elegidos son del mismo tipo (gasto o ingreso). Si no, aparece la nota "Elige solo gastos o solo ingresos". Se guarda con `useSaveTransaction` armando el `TransactionInput` de cada uno con la nueva categoría. Si la nueva categoría no es de reembolso, `refund_splits` queda en `[]`; si cambia de reembolso a ingreso normal o al revés, `budget_month` vuelve a automático (`null`).
- **Título grande que se encoge**: aplica a Movimientos, Presupuesto, Más y las pantallas con `BackHeader`. Inicio no tiene título grande (abre con la cifra).

## Avance

Al terminar una etapa se marca su casilla en el mismo commit. Para seguir en una conversación nueva: "Continúa con la siguiente etapa de docs/fase5-plan.md".

- [x] Etapa 1: Pestaña Más y Correos de Gmail
- [x] Etapa 2: Vidrio iOS 26 y título que se encoge
- [x] Etapa 3: Hoja arrastrable y selector de categorías
- [x] Etapa 4: Teclado numérico del registro rápido
- [x] Etapa 5: Skeletons y barras animadas
- [x] Etapa 6: Deslizar para recargar
- [x] Etapa 7: Gestos en filas, borrar con deshacer y estado vacío
- [x] Etapa 8: Selección múltiple y Confirmar todos
- [x] Etapa 9: Ahorro del año (Resumen + gráfica)
- [x] Etapa 10: Documentación

## Etapas (un commit por etapa, sin push)

Ciclo de cada etapa: código → `npm test` → `npm run build` → `npm run lint` → capturas en claro y oscuro a 390×844 comparadas antes y después → revisar en el diff que no haya datos privados → commit en inglés con Co-Authored-By.

### 1. Pestaña Más y Correos de Gmail
- `TabBar.tsx`: la cuarta pestaña pasa a ser "Más" (ícono nuevo `more`, tres puntos, en `Icon.tsx`) → `/mas`.
- `src/screens/settings/SettingsScreen.tsx` → `MoreScreen.tsx`. Es una lista agrupada:
  - Gmail: "Por revisar" (contador de pendientes) y "Correos de Gmail" (contador de no reconocidos).
  - Ajustes: Cuentas, Categorías y Presupuesto del mes.
  - Próximamente.
  - Sesión.
  - Los contadores son una insignia gris a la derecha de la fila (prop nueva `badge` en `ListRow`).
- `usePendingCount` (`src/data/review.ts`) se parte en `usePendingReviewCount` y `useImportErrorCount`. Inicio sigue mostrando "N por revisar" con la suma de las dos, como hoy.
- `ReviewScreen.tsx` deja solo los importados. Los no reconocidos y los ignorados (`ErrorItem`, `IgnoredEmails`) pasan a `src/screens/GmailEmailsScreen.tsx`.
- `App.tsx`: rutas `/mas/*` y redirecciones desde `/ajustes/*`. Se actualizan los enlaces internos (`/ajustes/cuentas/nueva` en Inicio y otros).
- Pruebas: TabBar (Más), redirecciones y contadores de MoreScreen.

### 2. Vidrio iOS 26 y título que se encoge
- `components.css`: borde especular en `.tabbar` y `.fab`, con un pseudo-elemento que lleva un gradiente brillante arriba a la izquierda y se desvanece, recortado con `mask` al borde de 1 px, y un brillo interior suave. Se conserva el respaldo sólido.
- `TabBar.tsx`: una lente de vidrio `.tabbar__lens` (ver `docs/diseno.md`) que se desliza con resorte y se arrastra con el dedo (`useLensScrub`). La pestaña activa cambia de color con la lente.
- Componente nuevo `src/components/LargeTitle.tsx`: un elemento centinela con `IntersectionObserver`. Mientras el título está visible, se escala un poco al estirar hacia abajo (overscroll). Cuando sale de la vista, aparece arriba una barra de vidrio fija (`.nav-bar`, con safe area) con el título chico centrado y una transición de opacidad. `BackHeader` lo reutiliza y pone "‹ Atrás" en la barra.
- Tokens nuevos en `tokens.css`: `--ease-spring`, `--dur-fast/med`, especular claro y oscuro. Regla global de `prefers-reduced-motion` que apaga las animaciones y transiciones nuevas.

### 3. Hoja arrastrable y selector de categorías
- `Sheet.tsx`: el arrastre empieza en la agarradera y el encabezado (pointer events), con resistencia hacia arriba. Al soltar, la hoja se cierra si bajó más de 120 px o si iba rápido; si no, regresa con un resorte. Prop `stacked` para abrir una hoja encima de otra (el selector sobre el registro rápido).
- Componente nuevo `src/components/CategoryPicker.tsx`:
  - Una fila `Categoría · Comida ›` (`ListRow` con valor y chevron) que abre una hoja con "Recientes" arriba y "Todas" abajo, listas agrupadas con palomita en la elegida.
  - Al elegir, la hoja se cierra.
  - Teclado: `role="listbox"`.
  - Función pura `recentCategories(options, recentIds, n=5)` en `categoryChips.ts` (que pasa a llamarse `categoryOrder.ts`) con sus pruebas. Se borran `quickCategories` y `allCategories` si dejan de usarse.
- Se reemplaza en el registro rápido (`TransactionForm.tsx`), en `ReviewCard.tsx` y en el filtro de categoría de Movimientos (que hoy es un select nativo). `ChipGroup` sigue en los chips de tipo y de modo de gráfica, que no son categorías.

### 4. Teclado numérico del registro rápido
- Función pura `src/features/transactions/keypad.ts`: `pressKey(value, key) → { value, valid }`, con pruebas (punto, borrar, límites, 0 inicial).
- `AmountInput.tsx` → `AmountDisplay.tsx`: el monto grande ya no es un input. Es un `output` con `aria-live` y la parte gris de centavos de `amountGhost`. El último dígito entra con un pequeño rebote (animación por `key`), y si la tecla es inválida, todo el monto tiembla (clase `--shake`).
- Componente nuevo `src/features/transactions/NumberPad.tsx`: cuadrícula 3×4 (1–9, ".", 0, borrar), teclas de al menos 54 px con respuesta al presionar. Va fijo al fondo de la hoja, junto al botón Guardar.
- El cuerpo del formulario se desplaza entre el monto y el teclado. Mientras Descripción o Nota tienen el foco, el teclado propio se oculta y aparece el del sistema. `useKeyboardInset` se conserva.
- `TransactionForm.test.tsx`: escribir el monto pasa a ser tocar las teclas.

### 5. Skeletons y barras animadas
- Componente nuevo `src/components/Skeleton.tsx` con variantes `hero`, `rows(n)` y `chart`, con brillo pasando y respetando reduced motion. `QueryState` recibe una prop `skeleton` y cada pantalla pasa la forma que le corresponde. Al cargar, el contenido entra con un `fade-in` de 200 ms.
- Barras: el relleno de `ProgressBar`, `StackedBudgetBar`, `SpendingList` y `CategoryBars` crece desde 0 al aparecer (`transform: scaleX` con `transform-origin: left`, keyframes de 600 ms). No cambia ningún ancho calculado.

### 6. Deslizar para recargar
- Componente nuevo `src/components/PullToRefresh.tsx`:
  - Envuelve el contenido de Inicio, Movimientos, Presupuesto y Más. Escucha los gestos táctiles solo cuando `scrollY === 0`.
  - Desplaza con resistencia elástica (`d = 0.5·dy`, con tope).
  - Ícono de flecha circular que gira según lo arrastrado y luego gira sin parar mientras recarga.
  - La recarga se dispara a los 70 px y llama a `queryClient.refetchQueries({ type: 'active' })`. Al terminar, el contenido regresa con un resorte.
- `base.css` ya trae `overscroll-behavior-y: none`, así que el elástico es el nuestro.

### 7. Gestos en filas, borrar con deshacer y estado vacío
- Componente nuevo `src/components/SwipeRow.tsx`:
  - Pointer events que bloquean el eje después de 10 px (el scroll vertical gana).
  - Acciones a la izquierda y a la derecha, que aparecen detrás de la fila.
  - Un deslizamiento completo dispara la acción.
  - Con teclado, las acciones están en botones.
- Movimientos: a la izquierda, "Borrar". Proveedor nuevo `src/features/transactions/UndoDelete.tsx`, que lleva el conjunto de borrados pendientes, el aviso de vidrio "Movimiento borrado · Deshacer" sobre la barra de pestañas, el temporizador de 5 s y el borrado inmediato al pasar a segundo plano. Las listas (Movimientos, Inicio y detalle de cuenta) ocultan los ids pendientes.
- Hoja de edición: "Borrar movimiento" pasa a ser `HoldButton` (componente nuevo, se llena en 0.6 s y lo anuncia `aria-live`).
- Por revisar: a la derecha confirma con los valores actuales de la tarjeta y a la izquierda descarta. La fila sale con una animación.
- Estado vacío de Por revisar: "Todo al día" con una palomita SVG que se dibuja (`stroke-dashoffset`) y un círculo que aparece.

### 8. Selección múltiple y Confirmar todos
- Movimientos:
  - Un botón "Seleccionar" junto al título entra al modo de selección (el título cambia a "N seleccionados" y el botón a "Listo").
  - Las filas muestran un círculo con palomita y los gestos se desactivan.
  - Barra flotante de vidrio (`SelectionBar.tsx`) en lugar de la barra de pestañas, con "Cambiar categoría" (abre `CategoryPicker`) y "Borrar (N)" como `HoldButton`.
  - Las mutaciones se lanzan con `mutateAsync` y `Promise.allSettled`; si alguna falla, aparece "No se pudieron cambiar N".
  - Función pura `bulkCategoryInput(transaction, category)` con pruebas.
- Por revisar: el botón "Confirmar todos (N)" en el encabezado de la sección usa la función pura `confirmableReviews(items)` (con pruebas) y `useConfirmReview` por cada uno.

### 9. Ahorro del año (skill dataviz)
- Resumen: la sección "Ahorro en {año}" se cambia por una sola línea, "En {año} llevas $X ahorrado · meta $Y", con `yearOverview` (sin cambios). Es una fila que lleva a `?vista=graficas`. Se quita el estado `fullYear`.
- Gráficas: sección nueva "Ahorro en {año}", con `src/features/charts/SavingsChart.tsx` en SVG propio:
  - Una barra por mes hasta el mes en curso, con su ahorro (los negativos bajo la línea base).
  - La meta como una marca horizontal punteada sobre cada mes; los meses sin meta no la llevan.
  - Tocar un mes muestra "Ahorraste $X · meta $Y" debajo, igual que `TrendChart`. Leyenda de 2 claves, `aria-label` por mes y el mes en curso marcado como "en curso".
  - Colores y contraste revisados con el validador del skill.

### 10. Documentación
- `docs/proyecto.md`:
  - Pantallas: Más en lugar de Ajustes, y la pantalla Correos de Gmail.
  - Registro rápido con teclado numérico y selector de categorías.
  - Ahorro del año en Gráficas.
  - Nota de que la Fase 5 de interacción se hizo antes que el pulido técnico (sin conexión y CSV).
- `docs/diseno.md`: componentes nuevos (teclado numérico, selector de categorías, filas deslizables, aviso de deshacer, botón de mantener presionado, barra de selección, título que se encoge, deslizar para recargar, skeletons) y reglas de movimiento (duraciones, resorte, reduced motion).

## Pruebas

- Nuevas, de funciones puras: `pressKey`, `recentCategories`, `confirmableReviews`, `bulkCategoryInput`.
- Nuevas, de componentes:
  - MoreScreen (filas y contadores).
  - CategoryPicker (recientes, elegir, cerrar).
  - HoldButton (soltar antes no dispara).
  - UndoDelete (deshacer no borra; al vencer, borra).
- Se ajustan: `TransactionForm.test.tsx` (teclado y selector), `ReviewCard.test.tsx` (selector), `TransactionsScreen.test.tsx` (filtro de categoría) y `TabBar.test.tsx`.
- Las pruebas de cálculo (`lib/budget`, `balances`, `dates`, `money`) no se tocan.

## Verificación

- En cada etapa: `npm test`, `npm run build` y `npm run lint` en verde.
- Capturas con los scripts de la memoria `phase4-screenshots` (`shoot.mjs`, en la carpeta temporal, con Playwright por `npx` fuera del proyecto, con el perfil de sesión; si caducó, inicias sesión una vez). Son de 390×844, en claro y oscuro, antes y después de cada etapa. Los estados de interacción (hoja del selector, teclado, fila deslizada, barra de selección, aviso de deshacer, barra de título compacta y skeleton con la red lenta) se capturan con pasos de Playwright y gestos táctiles emulados (`hasTouch`).
- Reduced motion: captura con `reducedMotion: 'reduce'` para comprobar que no queda nada animado. Respaldo de vidrio con `prefers-reduced-transparency`.
- Las capturas tienen datos reales: se quedan en la carpeta temporal.
- Al final: lista de commits y un resumen de qué probar en el iPhone (los gestos, el arrastre de la hoja y deslizar para recargar en la PWA instalada). Sin push.
