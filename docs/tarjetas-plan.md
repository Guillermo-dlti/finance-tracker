# Carrusel de tarjetas en Inicio (plan)

## Contexto

Hoy las cuentas de Inicio son un grupo de filas (`ListRow`) entre el hero "te quedan" y Recientes ([HomeScreen.tsx](src/screens/HomeScreen.tsx)), y cada fila lleva con un `Link` normal a `/cuentas/:id` ([AccountDetailScreen.tsx](src/screens/AccountDetailScreen.tsx)). La idea es cambiarlas por un carrusel de "tarjetas físicas" con perspectiva 3D: la tarjeta activa filtra Recientes y, al tocarla, se abre su detalle con una transición compartida. El diseño ya se validó en un prototipo, así que este plan cubre el cómo, no el qué.

**No hace falta tocar Supabase.** Todo sale de lo que ya hay: `accounts.type`, `accounts.last_four` (es un arreglo: se muestra el primero), `useAccountBalances()` y la tabla `transactions` (Recientes filtra por `account_id`/`to_account_id`, igual que `useTransactions`).

Mismo método que en las fases anteriores: este plan va con casillas en `docs/tarjetas-plan.md`. Hay un commit por etapa que marca su casilla y no se hace push hasta que lo revises. Las etapas se hacen de corrido; cada una se verifica con pruebas, build y capturas, y las pruebas en el iPhone van al final (ver Verificación).

## Decisiones (dime si alguna no te sirve)

1. **Detalle: navegación a `/cuentas/:id` con View Transitions, no una transición compartida dentro de Inicio.** Por qué:
   - La ruta, el regreso del historial (el botón atrás de Android/navegador y `history.back()`), recargar la página y "Ver todos → Movimientos → atrás" ya funcionan. Con una transición dentro de Inicio habría que inventar un estado de "detalle abierto" sin URL y duplicar `PullToRefresh`, `LargeTitle` y el rebote.
   - `AccountDetailScreen` se reutiliza tal cual (Por pagar, Al corte, Periodo actual, fecha de pago y movimientos).
   - Safari 18+ (iOS 18) tiene View Transitions en el mismo documento. La opción `viewTransition` de react-router solo funciona con el router de datos, y la app usa `BrowserRouter` (que navega dentro de `startTransition`), así que `src/lib/viewTransition.ts` llama a `document.startViewTransition` y espera a que `TabLayout` avise que la ruta nueva ya está en pantalla. La tarjeta activa y la del detalle comparten `view-transition-name: account-card`, así que el navegador la lleva al encabezado. Inicio se va hacia atrás y se desvanece (con las otras tarjetas, el hero y Recientes), y el detalle entra desde abajo; al regresar, al revés. La barra de pestañas y el + tienen nombre propio y no se mueven. Al abrir, el detalle empieza arriba; al regresar, Inicio vuelve a donde estaba.
   - Sin soporte (iOS < 18) o con `prefers-reduced-motion`, navega igual pero sin animación (o con un fundido simple).
   - **Gesto de regreso:** la app no tiene hoy un swipe-back propio, y la PWA instalada en iOS no tiene el gesto de borde del sistema. Lo que sí existe es el historial: "‹ Inicio" hace `navigate(-1)` si se llegó desde Inicio (o a `/` si se abrió directo), así que el regreso del sistema y el botón dan lo mismo y la animación de vuelta se ve en los dos. No agrego un swipe-back nuevo (sería otra función); si lo quieres, va en otro plan.
2. **El detalle abre con la misma tarjeta** (estática, sin carrusel) en lugar de la cifra "Por pagar/Disponible" suelta. La tarjeta ya muestra la etiqueta y el saldo, así que debajo van "Pagas el …" (en crédito), Periodos y Movimientos, como hoy. Esto es lo que permite que "la tarjeta suba hacia el encabezado".
3. **Háptico:** hoy no hay ninguno en la app, y `navigator.vibrate` no existe en iOS Safari. No lo agrego; queda un solo punto (`onCardChange`) donde ponerlo después.
4. **"Recientes · Crédito"**: el tipo de la cuenta, o su nombre si otra cuenta activa tiene el mismo tipo (dos tarjetas de crédito). Con el nombre completo siempre, el título se cortaba. "Ver todos" lleva a `/movimientos?cuenta={id}`. Si la activa es "Agregar cuenta", Recientes muestra todo, como hoy.
5. **Sin cuentas:** el carrusel solo tiene la tarjeta "Agregar cuenta" (reemplaza el estado vacío actual). Las dos llevan a `/mas/cuentas/nueva`.
6. **Última tarjeta activa:** `localStorage['homeCardAccountId']` guarda el id (no el índice, para que sobreviva a cambios de orden). Si ya no existe o se archivó, se usa la primera. Se borra al cerrar sesión, junto a `lastAccountId` en [AuthProvider.tsx](src/auth/AuthProvider.tsx).
7. Las filas de cuentas en Inicio desaparecen. `accountSummary` deja de usarse en Inicio; si ya nada la usa, se borra con su prueba.

## Diseño de la tarjeta

Según el prototipo (sin marca del banco y sin verde, salvo la capa de enfrente del logo en crédito):

| Tipo | Fondo | Texto | Logo (atrás → enfrente) |
| --- | --- | --- | --- |
| Crédito | `linear-gradient(145deg, #26262A, #0E0E10)` | `#F5F5F7` | `#48484A`, `#8E8E93`, `#A4B46A` |
| Débito | `linear-gradient(145deg, #8A8A90, #4E4E53)` | `#FFFFFF` | blancos al 35 / 60 / 90 % |
| Efectivo | `linear-gradient(145deg, #F7F7F9, #DCDCE1)` | `#111111` | `#C7C7CC`, `#8E8E93`, `#48484A` |

En modo oscuro: crédito sube a `#3A3A3E → #1C1C1F` con un borde de 1 px `rgba(255,255,255,.08)` para que no se pierda sobre el `#000`; débito y efectivo bajan un poco el brillo (efectivo pasa a `#C7C7CC → #A1A1A6`). Todas llevan `box-shadow: 0 12px 30px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.12)`. Los colores van como variables `--card-*` en [tokens.css](src/styles/tokens.css).

- 300×190, radio 18, padding 18. Arriba: logo Stack de 22 px (las 3 capas como SVG en línea, mismas proporciones que `public/icon.svg`) y el tipo en mayúsculas de 11 px con letter-spacing (pedido explícito del brief).
- Centro: "Por pagar" / "A favor" / "Disponible" en 13 px y el saldo en 30 px bold, `tabular-nums`, con `formatCents` (en crédito, el valor absoluto, como en el detalle).
- Abajo: nombre a la izquierda, "· 1234" a la derecha si `last_four[0]` existe.
- Brillo: un pseudo-elemento con `radial-gradient(circle at var(--shine-x) 0%, rgba(255,255,255,.14), transparent 60%)`; `--shine-x` va de 20 % a 80 % según el desfase `o` de la tarjeta.
- "Agregar cuenta": misma medida, borde punteado de 1.5 px en `--text-secondary`, fondo transparente, ícono + y el texto.

## Movimiento (todo con refs, sin estado de React mientras se arrastra)

Lógica pura en `src/features/home/cardGeometry.ts` (probada con Vitest):
- `cardPose(o, reduced)` → `{ transform, opacity, zIndex, shineX }`. Normal: `translate3d(o*250px, 0, -|o|*140px) rotateY(-o*24deg)`; opacidad 1 hasta |o| = 1, baja lineal a 0 en 1.7; `zIndex = 100 - round(|o|*10)`. Con movimiento reducido: solo `translate3d(o*250px,0,0)` y la misma opacidad.
- `releaseIndex(index, dx, velocity, count)` → cambia si |dx| > 60 px o |v| > 0.5 px/ms, con tope en los extremos.
- `dragOffset(dx, index, count)` → `dx * 0.35` si se jala más allá de la primera o la última.

Componente `src/features/home/CardCarousel.tsx`:
- Contenedor `perspective: 1100px; touch-action: pan-y`, alto fijo (190 + sombra) y los puntos debajo.
- `pointerdown` con `setPointerCapture`; el eje se decide a los 8 px (igual que `PullToRefresh`, que ya ignora los deslizamientos de lado); si gana el vertical, se suelta. Mientras arrastra, un `requestAnimationFrame` escribe `style.transform/opacity/--shine-x` en cada tarjeta por ref, con `transition: none`.
- Al soltar: `transition: transform 560ms cubic-bezier(.2,.85,.25,1), opacity 560ms` y se aplica la pose del nuevo índice. Solo aquí cambia el estado de React (`activeIndex`), que mueve los puntos, Recientes y `localStorage`.
- Toque (< 6 px): en una tarjeta de atrás → la trae al frente; en la activa → abre el detalle (decisión 1); en "Agregar cuenta" activa → `/mas/cuentas/nueva`.
- `will-change: transform, opacity` en las tarjetas. Cada tarjeta es un `<button>` (la activa con `aria-label` "Crédito Visa, por pagar $1,234.00, abrir detalle"); las de atrás con `tabIndex=-1`.
- Puntos: `role="tablist"`, cada uno `role="tab"` con `aria-selected` y `aria-label` del nombre de la cuenta (o "Agregar cuenta"); la activa es una píldora de 18×6 en `--accent`, las demás de 6×6 en `--fill`; zona de toque de 44 px. Flechas izquierda/derecha cambian de tarjeta.

## Recientes filtrados

- `useRecentTransactions(limit, accountId?)` en [transactions.ts](src/data/transactions.ts): con `accountId` añade el mismo `or(account_id.eq…,to_account_id.eq…)` que `useTransactions`; la clave pasa a `['transactions','recent',limit,accountId ?? null]` (sigue bajo `transactionKeys.all`, así que la invalidación actual la alcanza).
- `placeholderData: keepPreviousData` para que no salte a skeleton al cambiar de tarjeta, y un prefetch de las tarjetas vecinas.
- La lista cambia con un fundido de 160 ms (`key` por cuenta y la clase `reveal` que ya existe).

## Etapas (un commit por etapa, sin push)

- [x] **1. Tarjeta y carrusel estático.** Guardar este plan en `docs/tarjetas-plan.md`. `AccountCard` (tipos, colores claro/oscuro, logo, brillo), `cardGeometry.ts` con sus pruebas y `CardCarousel` con poses, puntos y toques para cambiar de tarjeta (sin arrastre aún). Reemplaza las filas de cuentas en Inicio y recuerda la última tarjeta.
- [x] **2. Arrastre.** Pointer events, seguimiento al dedo sin transición, umbral de 60 px y velocidad, resistencia en los extremos, transición de 560 ms, teclado y `prefers-reduced-motion`. Pruebas de `releaseIndex`/`dragOffset` y una de componente (arrastre simulado con `fireEvent.pointer*`).
- [x] **3. Recientes por tarjeta.** El hook con `accountId`, el título "Recientes · {tipo o nombre}", "Ver todos" con la cuenta y el fundido. Prueba del hook (filtro y clave).
- [x] **4. Abrir el detalle.** Navegación con View Transitions, `view-transition-name` en la tarjeta activa y en la del detalle, animaciones de salida y entrada, `AccountCard` estática arriba en `AccountDetailScreen`, "‹ Inicio" con `navigate(-1)` y respaldo sin View Transitions o con movimiento reducido.
- [x] **5. Documentación y limpieza.** `docs/diseno.md`: componente "Carrusel de tarjetas", Inicio y Detalle de cuenta en "Estructura de pantallas" y la transición en "Movimiento". Borrar `accountSummary` si quedó sin uso (se borró). Al regresar del detalle, esa cuenta queda al frente en Inicio, aunque el detalle no se haya abierto desde ahí.

## Archivos

- Nuevos: `src/features/home/AccountCard.tsx`, `CardCarousel.tsx`, `cardGeometry.ts` (+ `.test.ts`), `CardCarousel.test.tsx`, `src/styles/` (sección `.card-carousel`/`.account-card` en `components.css`), `docs/tarjetas-plan.md`.
- Cambian: [HomeScreen.tsx](src/screens/HomeScreen.tsx), [AccountDetailScreen.tsx](src/screens/AccountDetailScreen.tsx), [transactions.ts](src/data/transactions.ts), [tokens.css](src/styles/tokens.css), [AuthProvider.tsx](src/auth/AuthProvider.tsx), [homeText.ts](src/features/home/homeText.ts), [docs/diseno.md](docs/diseno.md); posiblemente [LargeTitle.tsx](src/components/LargeTitle.tsx) para que el regreso pueda usar `navigate(-1)`.
- Se reutilizan: `useAccountBalances`, `useLookups`, `formatCents`, `paymentDate`, `QueryState` (skeleton), `useVisibleTransactions`, `TransactionRow`.

## Pruebas y repo público

Las pruebas usan cuentas inventadas ("Tarjeta Prueba", "Débito Demo", terminaciones `1111`, `2222`) y saldos ficticios. Antes de cada commit reviso el diff para que no se cuele ningún dato real; las capturas (con datos reales) se quedan en el scratchpad.

## Verificación

- Cada etapa: `npm test` y `npm run build` sin errores.
- Capturas a 390×844 en claro y oscuro con el script de la memoria (`shoot.mjs`), solo en el scratchpad.
- Las cinco etapas se hacen de corrido, sin detenerse a pedir pruebas en el iPhone: cada etapa se cierra con `npm test`, `npm run build` y capturas (claro, oscuro y movimiento reducido emulado; en la etapa 2, capturas a mitad de un arrastre simulado; en la 4, de la transición).
- Al final: resumen de lo que hizo cada commit y la lista de cosas que debes probar en el iPhone (`npm run dev -- --host` desde Safari en la misma red, o la PWA después del push). La lista incluye: arrastre fluido sin saltos, scroll vertical encima del carrusel, deslizar para recargar, puntos, toque en tarjetas de atrás, modo oscuro, Reducir movimiento (Ajustes → Accesibilidad) y, en la etapa 4, la ida y vuelta al detalle.
- La PWA instalada se prueba después de que hagas push (Vercel despliega desde `main`).
