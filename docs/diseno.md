# Diseño de la app (Fase 4: UX/UI, Fase 5: interacción)

Dirección: minimalista tipo Apple (iOS 26), monocromática con un solo acento verde olivo, modo oscuro automático. La referencia visual exacta son las pantallas en `private-samples/diseno/*.dc.html` (no versionadas porque llevan datos reales). Este documento es la fuente de reglas; las pantallas, la fuente de medidas.

## Principios

- Grises + un acento. El acento solo marca lo activo, los ingresos/reembolsos y la acción principal. Nada de colores por categoría.
- Sin emojis en ninguna parte. Íconos de línea (stroke 1.8, 24 px, esquinas redondeadas).
- Gastos en el color de texto normal, sin rojo. Pasarse del presupuesto se marca en coral (Inicio y Presupuesto: montos, barras y avisos). El rojo queda para las acciones destructivas (borrar, cerrar sesión) y los errores.
- El número que importa, grande: Inicio abre con el anillo del mes ("Te quedan" al centro) y Presupuesto con "Te quedan".
- Listas agrupadas tipo Ajustes de iOS: tarjetas blancas redondeadas sobre fondo gris, encabezados de sección en mayúsculas pequeñas.
- Se distingue por texto y tono, nunca solo por color.

## Tokens

| Token | Claro | Oscuro |
| --- | --- | --- |
| Fondo | `#F2F2F7` | `#000000` |
| Superficie (tarjetas) | `#FFFFFF` | `#1C1C1E` |
| Texto | `#111111` | `#F5F5F7` |
| Texto secundario | `#6C6C70` | `#98989F` |
| Separador | `#ECECF0` | `#2C2C2E` |
| Pista de barras / control segmentado sin transparencia | `#E3E3E8` | `#2C2C2E` |
| Acento | `#5A6B2E` | `#A4B46A` |
| Fondo suave del acento | `#E9ECDF` | `#2A2F1E` |
| Texto sobre acento | `#FFFFFF` | `#15190A` |
| Peligro (borrar, cerrar sesión, errores) | `#B3261E` | `#FF6961` |
| Coral (`--over`, te pasaste del presupuesto) | `#BF4E36` | `#F2806B` |

Grises para categorías (de mayor a menor gasto): `#1C1C1E`, `#48484A`, `#8E8E93`, `#C2C2C7` en claro; invertidos en oscuro (`#F5F5F7`, `#AEAEB2`, `#636366`, `#48484A`). Reembolsado: `#D1D1D6` (claro) / `#3A3A3C` (oscuro).

Modo oscuro: `prefers-color-scheme`, todos los colores como variables CSS.

Tarjetas de cuenta (`--card-*`), monocromas por tipo; el acento solo aparece en la capa de enfrente del logo de crédito:

| Tipo | Fondo claro | Fondo oscuro | Texto | Logo (atrás → enfrente) |
| --- | --- | --- | --- | --- |
| Crédito | `#26262A → #0E0E10` | `#3A3A3E → #1C1C1F` | `#F5F5F7` | `#48484A`, `#8E8E93`, `#A4B46A` (oscuro: `#5A5A5E` atrás) |
| Débito | `#8A8A90 → #4E4E53` | `#7C7C82 → #45454A` | `#FFFFFF` | blancos al 35 / 60 / 90 % |
| Efectivo | `#F7F7F9 → #DCDCE1` | `#C7C7CC → #A1A1A6` | `#111111` | `#C7C7CC`, `#8E8E93`, `#48484A` (oscuro: `#E5E5EA`, `#8E8E93`, `#3A3A3C`) |

Anillo del mes (`--ring-*`):

| Token | Claro | Oscuro |
| --- | --- | --- |
| Mini tarjetas | `rgba(116,116,128,.08)` | `rgba(118,118,128,.16)` |
| Primera vuelta pasada del presupuesto | `#8E8E93` | `#8E8E93` |
| Puntito del ritmo (relleno / borde) | `#111111` / fondo | `#FFFFFF` / fondo |

Tarjetas de cuenta: degradado a 145°. Sombra `0 14px 30px` negra al 18 % (60 % en oscuro) y un borde de luz `inset 0 1px 0` blanco al 12 %; en oscuro, además, un contorno de 1 px blanco al 8 % para que no se pierdan sobre el negro.

## Tipografía

- `-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif` (en iPhone es SF Pro).
- Números con `font-variant-numeric: tabular-nums`.
- Escala: cifra protagonista 50/56 bold, letter-spacing −1.5 px · título grande 34/41 bold · título de sección 20 bold · cuerpo 16–17 · secundario 13–15 · etiquetas de pestaña 10.

## Forma y espacio

- Márgenes laterales 20 px; separación entre bloques 20–22 px.
- Radios: tarjetas 16, control segmentado y su lente completos (cápsula), botones pill 16–18, botón principal 27, hoja inferior 32.
- Filas de lista: 12–14 px de padding vertical, separador de 1 px entre filas, nunca después de la última.
- Toques de al menos 44 px.

## Componentes

- **Barra de pestañas flotante de cristal**: 4 pestañas (Inicio, Movimientos, Presupuesto, Más), cápsula a 16 px de los bordes y 28 px del fondo (respetando la safe area), alto 62, fondo translúcido con `backdrop-filter: blur(24px) saturate(180%)` y `-webkit-backdrop-filter`, borde 1 px blanco translúcido, sombra suave. Pestaña activa en acento, sobre una sola pastilla que se desliza con resorte de una pestaña a otra. Borde especular: un anillo de 1 px que brilla arriba a la izquierda y se desvanece (gradiente recortado con `mask`; sin refracción, Safari no la tiene).
- **Botón + flotante**: círculo de 62 px junto a la barra, color acento con un brillo suave arriba y el mismo borde especular. Abre el registro rápido.
- **Respaldo sin transparencia**: con `prefers-reduced-transparency` o sin soporte de `backdrop-filter`, fondo sólido de superficie.
- **Control segmentado** (`SegmentedControl`, como el D / S / M / 6M / A de Fitness en iOS 26). Es el único selector de "una de varias opciones" de la app: tipo de movimiento, "Cuenta para", clase de pago de deuda, Te debe / Le debes, "¿Qué fue?", Resumen / Gráficas, Te costó / Gastaste / Reembolsos, el tipo en la hoja de filtros de Movimientos, el tipo de categoría y el tipo de cuenta.
  - Pista: cápsula de 40 px (32 px con `size="small"`, para ir en una fila), radio completo, 4 px de padding, fondo de vidrio `--seg-track` (gris translúcido con `backdrop-filter: blur(20px) saturate(160%)` y `-webkit-`).
  - Lente: cápsula de vidrio sobre la opción elegida, con degradado sutil de arriba abajo (`--seg-lens`), borde de 1 px translúcido, borde de luz `inset 0 1px 0` blanco al 12 % y sombra suave (`--seg-lens-shadow`). Se coloca con las medidas reales de cada opción, así que sirven anchos distintos (`fit`: cada opción mide lo que su texto, para las cinco de Movimientos). Al elegir otra opción se desliza en 450 ms con `--ease-lens` (`cubic-bezier(.22, 1.2, .36, 1)`, un poco de rebote). Al cargar aparece ya en su lugar, sin deslizarse.
  - Texto: la opción elegida en semibold y color de texto; las demás en `--text-2`. Cada opción reserva el ancho del semibold, así el texto no brinca al cambiar de peso.
  - Toque: elige la opción tocada.
  - Scrub: al presionar sobre la lente, o al arrastrar de lado más de 6 px desde cualquier parte, la lente crece (`scale(1.04, 1.14)`), se vuelve más translúcida (`--seg-lens-scrub`) y sigue al dedo sin saltos (centrada en el dedo, sin salirse de la primera ni de la última opción). La opción bajo el dedo se resalta en vivo, sin elegirse. Al soltar, la lente se acomoda con resorte en la opción más cercana y solo entonces se llama `onChange`, para no recargar datos en cada paso. Pointer events con `setPointerCapture` y `touch-action: pan-y`: si el gesto es vertical, el navegador se queda con el scroll y todo vuelve a como estaba. Sin selección de texto ni lupa (`user-select: none`, `-webkit-touch-callout: none`).
  - Accesibilidad: `role="radiogroup"` con su nombre y `role="radio"` + `aria-checked` en cada opción; solo la elegida (o la primera, si no hay) está en el orden de Tab; flechas izquierda/derecha (y arriba/abajo, Inicio, Fin) eligen; anillo de foco acento de 2 px.
  - Sin opción elegida ("¿Qué fue?" al abrir) no hay lente.
  - `prefers-reduced-motion`: la lente cambia de lugar sin resorte y no crece. `prefers-reduced-transparency` o sin `backdrop-filter`: pista `--fill` y lente `--segment-active` sólidas.
  - Funciones puras en `src/components/segmented.ts`: `indexAt` (la opción bajo el dedo, o la más cercana si sale del control), `lensLeft` (dónde va la lente al seguir al dedo) y `nextIndex` (teclado), con pruebas.
- **Selector de categoría**: fila "Categoría · Comida ›" que abre una hoja tipo selector de iOS: "Recientes" (las 5 más usadas, solo si hay más de 5) y "Todas" en orden alfabético. Palomita en la elegida; al elegir se cierra.
- **Selector de mes** (`MonthStepper`, Movimientos y Presupuesto): va justo debajo del título grande, a 8 px, alineado a la izquierda; es el único lugar donde se ve el mes (no hay subtítulo).
  - Forma: botón ‹ de 36 px (ícono en acento), una ventana de 184 px con el nombre del mes ("Diciembre 2026", 17 px semibold, centrado) y botón ›. Las flechas tienen 44 px de toque y en un límite se deshabilitan (opacidad 0.28).
  - Tira: los meses van en fila dentro de la ventana, con una máscara que difumina el 16 % de cada orilla. Cada nombre se separa del siguiente según su ancho real (como si midiera 91 %, más 12 px), así que los vecinos siempre se asoman lo mismo aunque el nombre sea largo. El del centro se ve completo; los vecinos a 82 % de tamaño y 45 % de opacidad, y se interpolan con la distancia mientras se arrastra.
  - Arrastre: pointer events con `setPointerCapture` y `touch-action: pan-y`. Un gesto que empieza vertical se suelta y deja el scroll; de lado, la tira sigue al dedo (máximo un mes, con resistencia elástica después y en los límites). Al soltar, si pasó de 40 px o fue un jalón rápido (más de 0.45 px/ms y 8 px), va al mes anterior o siguiente con un resorte de 480 ms (`--ease-card`, `cubic-bezier(.2,.85,.25,1)`); si no, regresa. `onChange` (y la carga de datos) ocurre solo al soltar. Las flechas, el teclado (← →) y la hoja hacen que la tira se deslice hasta el mes nuevo, pasando por los de en medio.
  - Límites (Movimientos y Presupuesto): del mes del movimiento más antiguo al mes actual (no hay movimientos futuros). El más antiguo es el menor entre la fecha del movimiento más antiguo (de cualquier estado) y el mes de presupuesto más antiguo de `monthly_totals` (un reembolso de enero puede contar para diciembre); sin movimientos, solo el mes actual (`useMonthRange` en `src/data/totals.ts`). En un límite la flecha se deshabilita y la tira rebota con resistencia; en la hoja, los meses fuera de rango y las flechas del año que solo llevan a ellos quedan deshabilitados. Si el rango es un solo mes, el nombre no es botón (no hay hoja).
  - Hoja "Elige un mes" (al tocar el nombre): año arriba con ‹ 2026 › (deshabilitadas fuera de los límites) y una cuadrícula de 3×4 con los meses abreviados (Ene, Feb…) sobre la pista de vidrio del control segmentado (`--seg-track`, radio 24). El mes elegido lleva la lente del SegmentedControl; los meses fuera de rango, opacidad 0.32 y deshabilitados; los que tienen movimientos, un puntito gris de 4 px debajo (`--text-3`). Elegir uno cierra la hoja y la tira se anima hasta él.
  - Puntitos: una consulta pequeña por año, solo con la hoja abierta. En Movimientos salen de la fecha de los movimientos confirmados; en Presupuesto (Resumen y Gráficas), de `monthly_totals` (mes de presupuesto, sin transferencias), que es lo que muestran sus gráficas.
  - Accesibilidad: el nombre es un botón con `aria-label` "Diciembre 2026, cambiar mes"; las flechas, "Mes anterior" / "Mes siguiente" (y "Año anterior" / "Año siguiente" en la hoja); cada mes de la cuadrícula se nombra completo ("marzo 2026, con movimientos") y el elegido lleva `aria-current`. La tira es `aria-hidden`.
  - `prefers-reduced-motion`: sin resorte ni tira animada; el mes cambia en su lugar. El arrastre sigue al dedo.
  - Funciones puras en `src/components/months.ts` (índice de mes, límites, `dragPosition`, `releaseMonth`, `slotPose`, `stripCenters`, celdas del año), con pruebas.
- **Hoja de filtros** (Movimientos y Gráficas de Presupuesto):
  - Botón: circular de 38 px, fondo de superficie, ícono de filtro (tres líneas que se van achicando) en acento, a la derecha del título (junto a "Seleccionar" en Movimientos; en Presupuesto, solo en Gráficas, donde no hay "Editar"). Con filtros activos lleva un puntito de 9 px en acento arriba a la derecha, con un borde del color del fondo, y su nombre dice cuántos ("Filtros, 2 activos"). Se oculta en el modo de selección.
  - Hoja "Filtros": "Limpiar" a la izquierda (gris y deshabilitado sin filtros), título al centro y "Listo" (semibold) a la derecha. Los filtros se aplican en vivo; cerrarla de cualquier forma los conserva.
  - Cuentas: las tarjetas de cuenta en miniatura, dos por fila: 96 px de alto, radio 14, mismos colores y degradados que la tarjeta de cuenta, logo de 20 px y el tipo arriba a la derecha, nombre y "· terminación" abajo, sin saldo. Selección múltiple (ninguna = todas): la elegida lleva un anillo de 2.5 px en acento separado 2 px y una palomita blanca en un círculo de acento de 22 px en la esquina, que aparece con un pequeño rebote; las demás, a escala 0.97. Movimientos muestra también las archivadas, al final, atenuadas y con "Archivada" en lugar del tipo; Gráficas, solo las activas y las archivadas que ya estén elegidas.
  - Tipo (solo Movimientos): el control segmentado de cinco opciones (`fit`).
  - Categorías (solo Movimientos): listas agrupadas "Categorías de gasto" y "Categorías de ingreso", en orden alfabético, con una palomita en acento a la derecha de las elegidas (`role="checkbox"`). Selección múltiple.
  - Chips: con filtros activos, debajo del mes aparece un solo renglón con scroll horizontal (hasta las orillas de la pantalla, sin barra) de chips de 32 px en acento translúcido (acento al 14 %, texto en acento semibold) con una ✕: cuentas (con el nombre corto de Inicio: el tipo, o el nombre si otra cuenta activa comparte tipo), luego categorías, luego el tipo. Tocar un chip quita ese filtro ("Quitar filtro: Crédito"). Sin filtros, el renglón no existe.
  - Vacío con filtros: "Ningún movimiento con estos filtros" y el botón "Limpiar filtros". Sin filtros: "No hay movimientos en este mes."
  - Dónde viven: Movimientos en la URL (`cuenta` y `categoria` separadas por coma, `tipo`), así que "Ver todos" de Inicio o del detalle de cuenta (`?cuenta=…`) y las categorías de "En qué se fue" (`?categoria=…`) abren Movimientos filtrado y con su chip. Gráficas, en el estado de la pantalla.
  - Funciones puras en `src/features/filters/filters.ts` (leer y escribir la URL, chips, quitar y limpiar), con pruebas.
- **Barra de progreso**: 6 px, pista gris, relleno acento.
- **Barra apilada de presupuesto**: 14 px, mide siempre "Puedes gastar"; hasta 3 categorías + "Otras" en grises, lo que queda en la pista. Sin etiquetas dentro: al tocar un segmento se resalta en acento y debajo se muestra "Categoría · $monto · % de lo que puedes gastar". Texto de ayuda "Toca la barra para ver cada categoría".
- **Hoja inferior** (registro rápido): sobre fondo oscurecido, vidrio claro, agarradera, "Cancelar" a la izquierda, botón Guardar ancho completo abajo. Se arrastra desde la agarradera o el encabezado: al soltarla a más de 120 px (o con un jalón rápido) se cierra; si no, regresa con resorte. Una hoja puede abrirse encima de otra (el selector sobre el registro).
- **Teclado numérico** (registro rápido): cuadrícula 3×4 (1–9, punto, 0, borrar) fija abajo junto a Guardar, teclas de al menos 54 px; el monto grande siempre visible arriba. El dígito nuevo entra con un pequeño rebote; una tecla inválida hace temblar el monto. Mientras Descripción, Nota o un monto de las secciones de personas tienen el foco, el teclado propio se oculta y aparece el del sistema.
- **Título grande que se encoge**: título de 34 px que al desplazar se achica y se desvanece mientras baja una barra de vidrio fija arriba con el título chico (y el regreso o la acción, si hay). Si el nombre del regreso no cabe completo junto al título (p. ej. "‹ Presupuesto" con "Editar presupuesto"), en la barra solo queda la flecha, como en iOS; el título nunca se encima. Al jalar hacia abajo el título crece un poco.
- **Deslizar para recargar** (Inicio, Movimientos, Presupuesto, Más): solo desde arriba del todo; el contenido baja con resistencia elástica, un ícono circular gira según lo jalado y luego sin parar mientras recarga (se dispara a los 70 px).
- **Rebote al final** (todas las pantallas con pestañas, también las que tienen "‹ Atrás"): `base.css` apaga el rebote nativo para que funcione deslizar para recargar, así que el de abajo es nuestro. Al seguir empujando hacia arriba en el fondo de una pantalla que se desplaza, el contenido sube con la misma resistencia que arriba y regresa con el mismo resorte, sin recargar. Un desplazamiento rápido que llega al fondo rebota un poco (máximo 40 px). No actúa dentro de las hojas, sobre la barra de pestañas, el botón +, la barra de selección o el aviso de deshacer, ni en deslizamientos de lado. Se hace con un espacio al final que crece y se desplaza, no moviendo el contenido, para que la barra de título compacta (fija) no se mueva.
- **Filas deslizables**: el eje se decide a los 10 px (gana el scroll vertical); la acción aparece detrás de la fila en su color y un deslizamiento de casi media fila la ejecuta. Movimientos: a la izquierda "Borrar" (rojo). Por revisar: a la derecha "Confirmar" (acento), a la izquierda "Descartar" (gris). Si no se puede confirmar, la fila regresa con un temblor y la tarjeta dice qué falta.
- **Aviso de deshacer**: cápsula de vidrio sobre la barra de pestañas, "Movimiento borrado" + "Deshacer" en acento, 5 segundos.
- **Mantener presionado**: botón que se llena de rojo de izquierda a derecha en 0.6 s y solo entonces actúa; un toque corto explica "Mantén presionado para confirmar". Se usa en "Borrar movimiento", en el borrado múltiple y en "Borrar deuda". La variante `hold-button--accent` (texto y relleno en acento) es para lo que no destruye: "Mostrar saldos" sin Face ID.
- **Modo de selección** (Movimientos): "Seleccionar"/"Listo" junto al título (el botón de filtros se oculta mientras), que cambia a "N seleccionados". Las filas llevan un círculo que se llena de acento y su fondo pasa al acento suave. Una barra de vidrio toma el lugar de las pestañas y el +: "Cambiar categoría" y "Borrar (N)" (mantener presionado), con una línea de estado arriba para avisos.
- **Skeletons**: mientras carga, bloques grises con la forma de lo que viene (filas, cifra, gráfica, días) y un brillo que pasa; aparecen a los 140 ms para no parpadear y el contenido entra con un fundido.
- **Interruptor** (Notificaciones): tipo iOS, 51×31. Pista gris (`--fill`), encendido en acento, perilla blanca de 27 px con sombra que se desliza con resorte. Es un checkbox nativo con `role="switch"`, nombrado por el título de su fila. Toda la fila lo activa y el subtítulo puede ocupar dos líneas.
- **Estado vacío de Por revisar**: "Todo al día" con un círculo que aparece y una palomita que se dibuja.
- **Sugerencia de pago** (tarjeta de Por revisar): bloque en acento suave arriba de la tarjeta, como el de posible duplicado: "¿Es el pago de {nombre}?" en seminegrita y debajo "$X de $Y pendientes" en gris, con "Sí, ligar" (botón principal) y "No" (enlace). Si hay remitente que recordar, entre el texto y los botones va un grupo blanco con el interruptor "Recordar esta cuenta para {persona}" (y su nota en gris cuando viene apagado). En "Pago de deuda" del formulario, el mismo interruptor va como segunda fila del grupo de la persona. Deslizar a la derecha sigue confirmando sin ligar.
- **Fila de deuda** (Personas): descripción y "tipo · fecha" a la izquierda, lo pendiente a la derecha, y debajo "Pagado $X de $Y" con la barra de progreso de 6 px. Las saldadas van en "Saldadas (N)", plegada.
- **Anillo del mes** (Inicio, en lugar del hero con barra): sin tarjeta, directo sobre el fondo de la pantalla, como en Fitness; así las tarjetas de cuenta son los únicos objetos "físicos" (degradado y sombra) de Inicio. Todo sale de `budgetTicket`, igual que Presupuesto; los cálculos del anillo están en `monthRing` (`src/features/home/monthRing.ts`).
  - Arriba a la izquierda "Diciembre · día 17 de 31" en 15 px y gris.
  - Anillo de 236 px: radio 100, grosor 18, extremos redondeados, empieza arriba. Pista en `--fill`. Primera vuelta = min(Te costó / Puedes gastar, 1), en acento; si te pasaste, en gris (`--ring-spent-over`). Segunda vuelta = min(Te costó / Puedes gastar − 1, 1) en coral, encima de la primera y con una sombra ligera; de 200 % en adelante el anillo queda lleno.
  - Puntito de 10 px (`--ring-dot`, borde del color del fondo) sobre la pista, en el ritmo ideal de hoy: Puedes gastar × día / días del mes. Debajo del anillo, "● dónde deberías ir hoy" en 12 px.
  - Al centro: "Te pasaste por" / "Te quedan" (o "Con los fijos por pagar te faltan") en 13 px gris; el monto en 36 px bold, `tabular-nums`, coral si te pasaste (31 px desde 10 caracteres y 27 px desde 11, para que quepa); debajo, en 13 px, "105% del presupuesto" (hacia arriba, nunca 100 % si te pasaste) o "$733.33 por día" (lo que queda entre los días que faltan, contando hoy).
  - Tres mini tarjetas en una cuadrícula de 3 columnas (`--ring-tile`, un relleno gris translúcido de poco contraste, sin sombra; radio 14): "Te costó", "Presupuesto" y "Vs. ritmo", en pesos sin centavos. "Vs. ritmo" = Te costó − ritmo de hoy: "+$X" en coral si vas arriba, "−$X" en acento si vas abajo, "$0" sin color si vas justo.
  - En un mes ya cerrado (hoy Inicio siempre muestra el mes en curso): sin puntito ni leyenda, solo el nombre del mes arriba, y "Ahorraste" / "Te pasaste" en lugar de "Vs. ritmo".
  - Con Puedes gastar en $0: anillo vacío, sin puntito, "Puedes gastar $0 este mes" bajo el monto y "—" en "Vs. ritmo".
  - Accesibilidad: el SVG va con `aria-hidden` y la tarjeta es `role="img"` con un `aria-label` completo ("Diciembre, te pasaste por $1,000.00, gastaste 105% del presupuesto, vas $10,032 arriba del ritmo de hoy").
  - Mientras carga, el skeleton `ring`: la línea del mes, un disco gris del tamaño del anillo y la fila de mini tarjetas.
- **Tarjeta de cuenta**: 300×190, radio 18, padding 18×20, color según el tipo (tabla de tokens). Arriba a la izquierda el logo de Stack (las tres capas, 27 px) y a la derecha el tipo en mayúsculas de 11 px con espaciado de 1.2 px; al centro "Por pagar" / "A favor" (crédito) o "Disponible" en 13 px y el saldo en 30 px bold con `tabular-nums`; abajo el nombre a la izquierda y "· 1234" (la primera terminación, si hay) a la derecha. Sin marca del banco. Un brillo radial blanco muy suave se desliza de lado según la posición de la tarjeta, como luz sobre plástico. Se usa en el carrusel de Inicio y arriba del detalle de cuenta. Con "Ocultar saldos", el saldo va tapado (ver abajo).
- **Carrusel de tarjetas** (Inicio): las cuentas activas como tarjetas, más una tarjeta punteada "Agregar cuenta" al final (fondo del color de la pantalla, abre el alta de cuenta). Ocupa todo el ancho y se mueve con scroll horizontal nativo (como un carrusel de iOS): `scroll-snap-type: x mandatory`, sin barra, un hueco de 250 px por tarjeta con `scroll-snap-align: center` y `scroll-snap-stop: always` (un jalón fuerte avanza una sola tarjeta). El desplazamiento vertical sigue siendo de la página.
  - Cada tarjeta está a `o = i − scrollLeft/250` cartas del frente. El scroll ya la pone a o·250 px del centro; la pose solo la gira y la aleja: `rotateY(−o·24°)` y `−|o|·140px` de profundidad, con su propia `perspective(1100px)` corrida al centro (se ve igual que una perspectiva común). La pose va en la tarjeta y no en su hueco: el navegador calcula el snap con la caja transformada. Opaca hasta |o| = 1 y transparente desde 1.7, `z-index` por cercanía. Se escribe directo en el DOM en cada cuadro del scroll, sin transición ni re-render.
  - La tarjeta activa (puntos, Recientes, la recordada) cambia cuando el scroll termina (`scrollend`, o 100 ms quieto) y el dedo ya se soltó.
  - Tocar una tarjeta de atrás la trae al frente; tocar la del frente, ya quieta, abre su detalle (un deslizamiento no cuenta como toque). La tarjeta es un `div` que escucha el toque, con un botón transparente debajo de la cara que la nombra y recibe el teclado; así la cara puede llevar botones propios (el ojo del saldo), que detienen su toque para no abrir el detalle. Debajo, puntos de paginación (`role="tab"` con el nombre de la cuenta): 6 px en gris, el activo una píldora de 18 px en acento. Las flechas del teclado también cambian de tarjeta. Puntos, flechas y toques se deslizan con `scrollTo` suave.
  - **Scrub de los puntos** (como los de la pantalla de inicio del iPhone): la zona de los puntos (≥ 44 px de alto, más ancha que los puntos, `touch-action: none`) entra en modo scrub al mantener el dedo ~250 ms o al arrastrar más de 8 px de lado (`setPointerCapture`); un toque normal sigue saltando al punto. En scrub la zona crece 18 % y toma fondo de cápsula de vidrio; la posición horizontal del dedo se mapea al punto más cercano (`dotIndexAt`, aunque el dedo salga de la cápsula) y el carrusel hace `scrollTo` suave a esa tarjeta sin esperar a la anterior. La tarjeta activa, Recientes y la recordada cambian al soltar. Con movimiento reducido, sin agrandado y con `scrollTo` instantáneo.
  - Recuerda la última tarjeta al frente (`localStorage`, por id; se borra al cerrar sesión) y abre ya en ella, sin animación.
  - Con movimiento reducido no hay giro ni profundidad y los saltos son instantáneos.

- **Ocultar saldos** (cortina de privacidad contra miradas ajenas, no seguridad: los saldos se cargan como siempre y solo se tapan en pantalla):
  - Dónde: el saldo de la tarjeta de cuenta, en el carrusel de Inicio y en el detalle de cuenta, y en el detalle de una tarjeta de crédito "Al corte" y "Periodo actual" (sin ojo propio: se tapa el monto de la fila y tocarlo pide Face ID). Todos comparten un estado: se revelan y se tapan juntos. Las miniaturas de la hoja de filtros no llevan saldo. Los montos del presupuesto, de los movimientos y de las personas no se tapan.
  - Componente `PrivateAmount` (`src/features/privacy/PrivateAmount.tsx`): el monto con su propia clase de estilo, o "$•••••" en su lugar con ese mismo estilo; con `eye`, el ojo al lado (la tarjeta).
  - Tapado: "$•••••" en el mismo estilo del saldo (30 px bold, alto de línea 36), alineado igual, así la tarjeta no salta. Junto al saldo, el ojo tachado (20 px, opacidad 0.75, 36 px de alto con 44 px de toque, sin crecer la línea).
  - Tocar el ojo o el saldo tapado pide Face ID; si pasa, se ven todos los saldos a la vez y el monto entra de borroso a nítido en 250 ms (`privacy-unblur`); el ojo se abre. Tocar el ojo abierto los tapa sin pedir nada. En el carrusel solo responden en la tarjeta del frente (en las de atrás el toque la trae al frente) y el resto de la tarjeta sigue abriendo el detalle.
  - Se tapan solos a los 5 minutos y al pasar la app a segundo plano (`visibilitychange`).
  - Ajuste: interruptor "Ocultar saldos" en Más → Ajustes, encendido por defecto. Encenderlo configura Face ID; apagarlo con los saldos tapados pide Face ID primero. Al cerrar sesión se olvidan la llave y el ajuste.
  - Face ID con WebAuthn: una llave de acceso de plataforma (`authenticatorAttachment: 'platform'`, `userVerification: 'required'`, `residentKey: 'preferred'`, `rp.id` el dominio). Su id se guarda en `localStorage` (no es secreto). Revelar es `navigator.credentials.get` con ese id; basta con que resuelva: no hay servidor que valide la firma. Si no hay llave todavía, el primer toque la registra (eso ya pide Face ID). Se llama directo desde el toque, sin `await` antes, porque Safari solo muestra Face ID dentro del gesto.
  - Respaldo: sin WebAuthn, si falla o si la llave ya no existe, la hoja "Mostrar saldos" dice por qué, ofrece "Configurar Face ID" (otra llave con el mismo usuario, que reemplaza la anterior) y un botón de mantener presionado "Mostrar saldos" en acento. Cancelar Face ID no hace nada; como iOS da el mismo error al cancelar y cuando la llave se borró, a la segunda cancelación seguida aparece la hoja.
  - Accesibilidad: el saldo tapado se llama "Saldo oculto" (fuera del orden de Tab; el ojo basta) y el ojo "Mostrar saldos" / "Ocultar saldos"; el nombre de la tarjeta del carrusel dice "Saldo oculto" en lugar del monto.
  - Código en `src/features/privacy/`: `balancePrivacy.ts` (tiempos y `localStorage`), `webauthn.ts` (registrar y verificar), `useBalancePrivacyState` (estado, con pruebas y WebAuthn simulado) y `BalancePrivacyProvider` (contexto y hoja de respaldo).
- **Ligar un cargo** (detalle de persona): para que alguien deba parte de un gasto ya guardado sin buscarlo en Movimientos.
  - Hoja "Ligar un cargo" de alto completo: selector de mes (mismos límites que Movimientos), buscador "Buscar por descripción" (campo gris de 40 px, radio 12, lupa; busca en la descripción y el comercio, sin acentos ni mayúsculas) y los gastos confirmados del mes agrupados por día, con la misma fila de Movimientos.
  - Fuera de la lista: ingresos, transferencias, los gastos ya ligados a esta persona, los que otras personas ya deben completos y los pagos de deuda ("Le pagaste"), porque al guardar la parte reemplazaría al pago. Función pura `linkableExpenses` (`src/features/people/linkCharge.ts`), con pruebas.
  - Al elegir uno se cierra la hoja y se abre ese movimiento en el registro rápido con "¿Alguien te debe parte?" abierto: sus partes guardadas y una fila nueva con esta persona (prefill `share`), con el mismo cálculo, validación y guardado (`save_transaction`). Al guardar se vuelve a la persona, con la deuda en "Te debe".

## Ícono de la app

- Nombre: **Stack** (manifest `name` y `short_name`, `apple-mobile-web-app-title`, `<title>` y la pantalla de inicio de sesión).
- Símbolo: tres tarjetas apiladas de esquinas redondeadas; las de atrás en grises y la de enfrente en el acento.
- Fuente única: `public/icon.svg`, versión oscura, cuadrada y a sangre: fondo `#0E0E10` sin esquinas redondeadas, porque iOS y Android aplican su propia máscara. Tarjetas `#48484A`, `#8E8E93` y `#A4B46A`.
- `docs/brand/` guarda la versión clara (`icon-light.svg`: fondo `#F2F2F7`, tarjetas `#C7C7CC`, `#8E8E93` y `#5A6B2E`) y un PNG de 1024 px. No se usan en la app.
- Los PNG y el favicon se generan con `npm run generate-pwa-assets` (`pwa-assets.config.ts`): apple-touch-icon 180, 64, 192, 512, maskable 512 y `favicon.ico`. Sin padding extra, porque el SVG ya trae su fondo y su margen.
- Zona segura del maskable: el símbolo cabe en el círculo central de radio 40 % (llega a ~36 %), así que ninguna máscara lo corta. Si cambia el símbolo, revisarlo de nuevo.
- En la pantalla de inicio de sesión, el ícono a 64 px con radio 14 px y "Stack" debajo, centrados sobre el formulario.

## Estructura de pantallas

- **Inicio**: anillo del mes (ver Componentes). Tarjeta "N por revisar" (solo si hay) que lleva a la bandeja. Encabezado "Cuentas" (20 px bold, como "Recientes") y el carrusel de tarjetas de cuentas. Recientes (3) de la tarjeta al frente, con su tipo en el título ("Recientes · Crédito"; el nombre si dos cuentas comparten tipo) y "Ver todos" filtrado por ella; con "Agregar cuenta" al frente, los de todas. Al cambiar de tarjeta la lista anterior se atenúa y la nueva entra con un fundido.
  - Ritmo vertical: ~30 px entre bloques (anillo o aviso → "Cuentas", puntos → "Recientes"; la zona de 44 px de los puntos ya pone 19 px), 12 px de "Cuentas" a sus tarjetas y 8 px de "Recientes" a su lista.
- **Movimientos**: título grande con el botón de filtros y "Seleccionar", selector de mes, chips de los filtros activos (si hay), lista agrupada por día con encabezado en mayúsculas. Fila: descripción; debajo "Categoría · Cuenta"; monto a la derecha (ingresos en acento con +, transferencias en gris sin signo).
- **Registro rápido**: segmentado Gasto/Ingreso/Transferencia y monto grande centrado arriba; en medio las filas Categoría (selector), Cuenta, Fecha, Descripción y Nota; abajo el teclado numérico y Guardar.
  - En gastos, un botón "¿Alguien te debe parte?" abre su sección: filas Persona (selector) · Monto · quitar, "Todo" y "Dividir en partes iguales" en el encabezado ("Todo" le pone a la última fila lo que queda sin repartir, el gasto menos las demás partes; se deshabilita si no queda nada; se llama "Todo lo que queda a {persona}"), "+ Agregar persona" y, al pie, "Te toca $X. El gasto cuenta completo hasta que te paguen." Una parte ya pagada dice "X ya te pagó $Y" y no se quita. Con "Le presté" la sección se llama "¿A quién le prestaste?".
  - En ingresos y gastos, si hay deudas abiertas, la sección "Pago de deuda": "Te pagó" o "Le pagas a" (selector, "Nadie" por defecto), un segmentado si la persona tiene deudas de más de una clase, y al pie cómo se reparte ("deuda · $X"), "Queda pendiente $X" o "Queda saldado" y qué pasará en el presupuesto. La categoría se pone sola y su fila dice "por el pago".
- **Presupuesto**: título con "Editar" (Resumen del mes en curso) o el botón de filtros (Gráficas); selector de mes, uno para Resumen y Gráficas (en Gráficas, si el mes sale de la ventana de 6 meses, la ventana lo sigue); chips de las cuentas elegidas (Gráficas); segmentado Resumen/Gráficas.
  - El mes vive en la URL (`?mes=AAAA-MM`, sin él es el mes actual; uno inválido o futuro también abre el actual). Tocar la pestaña abre el mes actual; regresar desde Movimientos ("En qué se fue") conserva el mes. Cambiar de vista conserva el mes.
  - Resumen: "Te quedan" grande + por día, barra apilada, y secciones agrupadas: Cuánto puedes gastar (Ingresos planeados, − Ahorro, = Puedes gastar), Lo que llevas (Gastaste, − Te reembolsaron, = Te costó, = Te quedan en acento), Gastos fijos (cada fijo con estado "Ya cargado" / "Por cargar" / "Cargado y reembolsado", = Libre para lo demás), En qué se fue (todas las categorías con barrita gris proporcional y, si hubo reembolso, "Gastaste $X · te reembolsaron $Y"), Ahorro del mes.
  - Resumen termina con la línea "En {año} llevas $X ahorrado · meta $Y" (de enero a hoy; en un año pasado, "En {año} ahorraste", del año completo), que lleva a Gráficas en el mismo mes.
  - Mes pasado (solo lectura): sin "Editar" ni "Configurar presupuesto"; tocar una categoría de "En qué se fue" abre sus movimientos como siempre. Usa el presupuesto, los fijos y los movimientos de ese mes con las mismas reglas (mes de presupuesto, reembolsos, solo confirmados). Arriba va el resultado final, la variante de mes pasado del anillo (`monthRing(...).result`): "Ahorraste $X" (Puedes gastar − Te costó, en color de texto) o "Te pasaste $X" (coral), y debajo "N% del presupuesto"; sin por día, sin puntito de ritmo, sin "Vs. ritmo" y sin el aviso del 80 %. "Lo que llevas" se llama "Lo que gastaste" y cierra con "= Ahorraste" o "= Te pasaste por". Gastos fijos: lo que no se cargó dice "No se cargó" (o "Se cargó $X de $Y" si fue en parte), no aparta nada ($0 en gris) ni cuenta en la barra o en "Libre para lo demás"; "Ya cargado" y "Cargado y reembolsado" igual. En Ahorro del mes, "te faltaron".
  - Mes pasado sin presupuesto guardado: "No tenías presupuesto en {mes} de {año}." y, si hubo gastos o reembolsos, "Lo que te costó" (Gastaste − Te reembolsaron = Te costó) y "En qué se fue"; si no, "Tampoco hubo gastos ese mes." Nunca se copia una configuración a un mes pasado.
  - Gráficas: control segmentado Te costó / Gastaste / Reembolsos; barras horizontales por categoría en dos tonos (te costó en gris oscuro, reembolsado en gris claro); tendencia de 6 meses (ingresos en acento, te costó en gris); ahorro del año (barras en acento desde una línea de cero, la meta de cada mes como marca punteada en color de texto sobre una franja del color de la superficie, el mes en curso rayado a 45°; leyenda Ahorro / Meta / En curso; el mes elegido con fondo gris y su detalle abajo).
- **Por revisar**: ya no es pestaña; se entra desde la tarjeta de Inicio o desde Más, y el regreso vuelve a donde se abrió. Mismo estilo de lista agrupada, "Confirmar todos (N)" en el encabezado de la sección.
- **Más** (antes Ajustes): lista agrupada con Gmail (Por revisar y Correos de Gmail, con contador), Ajustes (Cuentas, Categorías, Presupuesto del mes, Notificaciones y el interruptor "Ocultar saldos"), Cuentas con personas (Personas, con "Te deben $X" y "Le debes $Y" a la derecha), Próximamente y Sesión.
- **Personas** (`/mas/personas`, "‹ Más"): "Nueva persona", la sección "En total" (Te deben, Le debes), las personas activas con su saldo debajo del nombre y chevron, y "Archivadas" aparte.
- **Detalle de persona** (`/mas/personas/:id`, "‹ Personas", compartir y "Editar"): saldo grande ("Te debe", "Le debes" o "Están a mano"); botones secundarios en dos columnas, Anotar deuda, Ligar un cargo, Le presté, Te pagó y Le pagaste (Ligar un cargo y Le presté no en una persona archivada; los dos últimos solo si hay algo pendiente en ese sentido; si quedan nones, el último ocupa el ancho completo); secciones "Te debe" y "Le debes" con filas de deuda; "Saldadas (N)". Tocar una deuda abre una hoja con monto, pagado, pendiente, sus pagos (cada uno abre su movimiento) y "Ver gasto original", o Editar y "Borrar deuda" (mantener presionado) si se anotó a mano.
- **Compartir resumen** (detalle de persona): botón redondo de 34 px con el ícono de compartir de iOS (cuadro abierto con flecha hacia arriba), a la izquierda de "Editar". Solo aparece si el saldo dice "Te debe"; si están a mano o tú le debes, no hay nada que pedir y el botón no está. Abre la hoja "Compartir resumen": el mensaje en un textarea editable ("Mensaje", 16 px para que iOS no haga zoom) y el botón principal "Compartir".
  - El mensaje sale de `debtShareText` (`src/features/people/debtShare.ts`, con pruebas): "Hola {nombre} 👋 Te paso el resumen de lo que tenemos pendiente:", una línea "· {deuda} ({fecha corta}): {monto}" por cada deuda a tu favor con algo pendiente (de la más vieja a la más nueva; con pagos parciales, "… (ya me diste $X, faltan $Y)"), "· Menos lo que yo te debo: -$X" si también le debes, y "Total: {lo que falta}" (el neto, como la pantalla). El 👋 es parte del mensaje que se manda, no de la interfaz.
  - "Compartir" (`shareOrCopy`, `src/lib/share.ts`) abre la hoja de compartir del sistema con `navigator.share({ text })`. Si no existe o falla por algo que no sea cancelarla, copia al portapapeles, cierra la hoja y muestra "Copiado" 2 s en la cápsula de vidrio del aviso de deshacer. Si se cancela, la hoja sigue abierta. Si tampoco se puede copiar, un aviso en la hoja pide copiar el texto a mano.
- **Anotar deuda** (hoja): segmentado "Te debe" / "Le debes", monto grande con el teclado propio, Descripción y Fecha. En "Le debes", "¿Qué fue?" con "Un gasto mío" (aparece Categoría) o "Me prestaron dinero", sin opción elegida al abrir. Al pie, qué pasará en el presupuesto al pagarla.
- **Editar persona**: Nombre, "Remitentes recordados" (deslizar o "Olvidar") y Archivar / Desarchivar.
- **Notificaciones** (`/mas/notificaciones`, desde Más → Ajustes, con "‹ Más"). Antes de activar:
  - una tarjeta que explica qué avisa y el botón principal "Activar notificaciones";
  - si no se puede, una sola tarjeta con el motivo: agregar a la pantalla de inicio (con los tres pasos), iOS anterior a 16.4 o notificaciones bloqueadas.

  Ya activadas:
  - Avisos: un interruptor por tipo con su descripción y la nota de horario.
  - Privacidad: "Ocultar montos en notificaciones".
  - Prueba: "Enviar notificación de prueba" en acento, con el resultado debajo.
  - Este dispositivo: "Desactivar en este dispositivo" en rojo, igual que "Cerrar sesión".
- **Correos de Gmail**: los no reconocidos con su cuerpo y "Marcar como resuelto", y los últimos ignorados.
- **Detalle de cuenta** (`/cuentas/:id`, desde Inicio, "‹ Inicio"): la tarjeta de la cuenta centrada (con su saldo); en crédito, "Pagas el …" debajo y "Al corte" y "Periodo actual" con su rango de fechas; movimientos de la cuenta agrupados por día. Si se abrió desde Inicio, "‹ Inicio" regresa en el historial (igual que el regreso del sistema).

## Movimiento

- Duraciones: rápido 160 ms (toques, cambios de estado), medio 320 ms (hojas, pastilla de pestañas, avisos); las barras se llenan en 520–700 ms.
- Curvas: resorte suave (`cubic-bezier` con un poco de rebote) para lo que se mueve en respuesta a un toque; salida suave para fundidos.
- Lo que sigue al dedo (hoja, filas, deslizar para recargar, rebote al final, la tira del selector de mes) se mueve sin transición mientras se arrastra y suelta con resorte.
- Las barras de progreso y de gráficas crecen desde cero al aparecer, sin cambiar ningún ancho calculado.
- **Anillo del mes**: al entrar a Inicio se llena desde 0 con `stroke-dashoffset` en 900 ms (`--dur-ring`, curva `--ease-card`: `cubic-bezier(.2,.85,.25,1)`); la segunda vuelta empieza 300 ms después. Cuando cambian los datos (un movimiento nuevo, deslizar para recargar) anima del valor anterior al nuevo, sin volver a 0. Con movimiento reducido aparece ya lleno.
- `prefers-reduced-motion: reduce` apaga todas las animaciones y transiciones (regla global en `base.css`). El llenado de "mantener presionado" sí se ve, porque es información, no adorno. Los arrastres siguen al dedo pero regresan sin resorte, y el rebote de un desplazamiento rápido no aparece.
- **De la tarjeta al detalle** (View Transitions, Safari 18+): la tarjeta del frente vuela al encabezado del detalle (`view-transition-name: account-card`, 560 ms con la curva del carrusel) mientras Inicio se va hacia atrás (escala 0.94) y se desvanece en 220 ms, y el detalle entra desde 120 px abajo 60 ms después. Al regresar, al revés. La barra de pestañas y el + no se mueven. El detalle se abre arriba y al volver Inicio regresa a donde estaba. Sin soporte o con movimiento reducido, solo cambia de pantalla.
- Cada gesto tiene un botón equivalente (Borrar en la hoja de edición, Confirmar y Descartar en la tarjeta, Seleccionar en Movimientos, los puntos del carrusel).
