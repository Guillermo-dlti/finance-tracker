# Fase 8: Inicio más ligero, control segmentado iOS 26 y compartir lo que te deben (plan)

## Contexto

Tres cambios de interfaz, sin tocar la base de datos ni las funciones:

1. En Inicio, el anillo del mes va dentro de una tarjeta grafito y justo abajo están las tarjetas de cuenta, también grafito: se ven como dos cajas pesadas pegadas.
2. Los selectores de opciones (segmentados y chips) son de estilos distintos y ninguno se siente como el de iOS 26 (Fitness: D / W / M / 6M / Y).
3. No hay forma de mandarle a una persona el resumen de lo que te debe.

Mismo método que las fases anteriores: un commit por etapa, cada uno marca su casilla. Esta vez se ejecuta de corrido y, si pasan `npm test` y `npm run build`, se hace push a `main` al final. Se respeta `docs/diseno.md` y cada etapa lo actualiza.

## Etapas

- [x] **1. Plan.** Este documento.
- [x] **2. Inicio: el anillo sobre el fondo.** Ver "Inicio".
- [x] **3. Componente `SegmentedControl` (lente de vidrio).** Ver "Control segmentado". Componente, CSS, funciones puras con pruebas y documentación en `docs/diseno.md`. Como reemplaza al `SegmentedControl` de antes con el mismo nombre, sus siete usos ya lo toman aquí (y sus pruebas pasan de `group`/`button` a `radiogroup`/`radio`). De paso, el carrusel de Inicio aísla su `z-index` (sus tarjetas llegan a 100 y se encimaban a la hoja de registro, que usa 20).
- [x] **4. Reemplazar los selectores.** Los dos `ChipGroup` (modo de Gráficas y tipo en Movimientos) pasan al componente; "Cuenta para" usa `size="small"`; se quita la prop `radio`, se ajustan las pruebas y se borran `ChipGroup`, `radioKeyDown` y los estilos que queden sin uso.
- [x] **5. Compartir lo que te debe una persona.** Ver "Compartir".
- [ ] **6. Cierre.** `npm test`, `npm run build`, revisión de datos personales y push a `main`.

## Inicio

- El anillo deja de ser tarjeta: sin fondo, sin borde de luz, sin sombra y sin padding lateral. El texto "Diciembre · día 21 de 31", el anillo, la leyenda y las mini tarjetas quedan directo sobre el fondo de la pantalla, como en Fitness.
- El borde del puntito del ritmo usaba el color de la tarjeta: ahora usa `--bg`.
- Mini tarjetas más sutiles: un relleno gris translúcido de poco contraste, como el `quaternarySystemFill` de iOS (`rgba(116,116,128,.08)` en claro, `rgba(118,118,128,.16)` en oscuro), en lugar del `--fill` sólido. Sin sombra. Los montos siguen en 16 semibold.
- Antes del carrusel, el encabezado "Cuentas" con el mismo estilo que "Recientes" (título de sección de 20 px bold, `title-2`), porque en Inicio los encabezados son así; los de mayúsculas pequeñas son de las listas agrupadas.
- Las tarjetas de cuenta quedan como los únicos objetos "físicos" (degradado, sombra) de la pantalla.
- Ritmo vertical: la pantalla separa bloques con 22 px. Inicio usa un ritmo propio:
  - hero → (aviso "por revisar", si hay) → encabezado "Cuentas": 30 px;
  - "Cuentas" → carrusel: 12 px (el encabezado va con lo suyo);
  - carrusel → puntos: los 6 px que ya tiene;
  - puntos → "Recientes": 22 px;
  - "Recientes" → lista: los 8 px de `.section`.
- El skeleton `ring` cambia de bloque de tarjeta a un círculo del tamaño del anillo más la fila de mini tarjetas.

## Control segmentado

### Inventario de selectores actuales

| Dónde | Componente hoy | Opciones | Rol hoy |
| --- | --- | --- | --- |
| Registro rápido, tipo de movimiento | `SegmentedControl` | Gasto / Ingreso / Transferencia | radio |
| Registro rápido, "Cuenta para" (ingresos) | `SegmentedControl` chico en una fila | dos meses | botones |
| Registro rápido, "Pago de deuda" (clase) | `SegmentedControl` | clases de deuda | radio |
| Anotar deuda, dirección | `SegmentedControl` | Te debe / Le debes | radio |
| Anotar deuda, "¿Qué fue?" | `SegmentedControl` sin opción elegida al abrir | Un gasto mío / Me prestaron dinero | radio |
| Presupuesto, vista | `SegmentedControl` | Resumen / Gráficas | botones |
| Presupuesto · Gráficas, modo | `ChipGroup` | Te costó / Gastaste / Reembolsos | botones |
| Movimientos, tipo | `ChipGroup` desplazable | Todos / Gastos / Ingresos / Reembolsos / Transferencias | botones |
| Categorías, tipo | `SegmentedControl` | Gastos / Ingresos | botones |
| Cuenta nueva / editar, tipo | `SegmentedControl` | Crédito / Débito / Efectivo | radio |

No entran (no son selectores de opciones): los meses tocables de las gráficas de tendencia y ahorro, los segmentos de la barra apilada y los puntos del carrusel (ya tienen su propio scrub).

Todos pasan a `role="radiogroup"` con `role="radio"`: elegir una vista o un filtro también es elegir uno de varios.

### Diseño

- Pista: cápsula de 40 px de alto, radio completo, 4 px de padding interno, fondo de vidrio (`--seg-track`, translúcido con `backdrop-filter: blur(20px) saturate(1.6)` y `-webkit-`).
- Lente: cápsula encima de la opción elegida, degradado sutil de arriba abajo (`--seg-lens`), borde de 1 px translúcido, borde de luz `inset 0 1px 0 rgba(255,255,255,.12)` y sombra suave. Se mueve con `transform` y `width` (medidas reales de cada opción, así sirven anchos distintos) con 450 ms y `cubic-bezier(.3, 1.3, .4, 1)` (un poco de rebote).
- Texto de la opción elegida en semibold y color normal; las demás en `--text-2`. Para que el texto no salte al cambiar de peso, cada opción reserva el ancho del semibold (copia invisible del texto).
- Scrub: al presionar sobre la lente, o al arrastrar de lado más de 6 px desde cualquier parte, la lente crece 14 % de alto (`scale(1.04, 1.14)`), baja su opacidad de fondo y sigue al dedo sin transición. La opción bajo el dedo se resalta en vivo. Al soltar, la lente vuelve con resorte a la opción más cercana y solo entonces se llama `onChange`. Pointer events con `setPointerCapture`; `touch-action: pan-y`, así que si el gesto es vertical el navegador se queda con el scroll (`pointercancel`) y todo vuelve a como estaba. `user-select: none` y `-webkit-touch-callout: none`.
- Un toque normal (sin arrastre) elige la opción tocada.
- Teclado: flechas izquierda/derecha (y arriba/abajo) eligen la anterior/siguiente; solo la elegida está en el orden de Tab; foco visible con anillo acento de 2 px.
- `prefers-reduced-motion`: sin resorte ni crecimiento; la lente aparece en su lugar. `prefers-reduced-transparency` (o sin `backdrop-filter`): pista `--fill` sólida y lente `--surface` sólida.
- Sin opción elegida ("¿Qué fue?" al abrir): no hay lente.
- Variantes: `size="small"` (32 px, para "Cuenta para" en una fila) y `fit` (cada opción mide lo que su texto, para Movimientos con cinco opciones). Medido en el navegador: a 14 px las cinco no caben en 350 px, así que `fit` va a 13 px con 4 px de padding (lo que sobra se reparte) y a 12 px en pantallas de 375 px o menos.
- Funciones puras con pruebas (`segmented.ts`): `indexAt(x, segments)` (la opción bajo el dedo, o la más cercana si sale del control) y `nextIndex(index, key, count)` para las flechas.

## Compartir

- En el detalle de una persona, un botón con el ícono de compartir de iOS (cuadro con flecha hacia arriba) en el encabezado, a la izquierda de "Editar". Solo aparece cuando el saldo dice "Te debe" (neto > 0) y hay deudas pendientes a tu favor. La lógica de compartir o copiar va en `src/lib/share.ts` (`shareOrCopy`), con pruebas. Si están a mano o tú le debes, no aparece: un botón que no hace nada útil confunde más de lo que ayuda.
- Al tocarlo se abre una hoja "Compartir resumen" con el mensaje en un textarea editable y el botón principal "Compartir".
- Mensaje (función pura `debtShareText`, con pruebas):

  ```
  Hola Ana 👋 Te paso el resumen de lo que tenemos pendiente:
  · Cena (10 dic): $300.00
  · Boletos (2 nov): $500.00 (ya me diste $200.00, faltan $300.00)
  Total: $600.00
  ```

  - Solo deudas a tu favor con algo pendiente, de la más vieja a la más nueva. El título de cada una es el mismo de la lista (`debtTitle`).
  - El total es lo que falta. Si además tú le debes algo (y aun así el neto es a tu favor), va una línea "· Menos lo que yo te debo: −$X" y el total es el neto, que es lo que dice la pantalla.
  - El 👋 lo pidió el usuario en el mensaje; es texto que se manda, no interfaz, así que no rompe la regla de "sin emojis".
- "Compartir" llama a `navigator.share({ text })`. Si no existe, o falla por algo que no sea cancelar (`AbortError`), copia al portapapeles, cierra la hoja y muestra el aviso "Copiado". Si se cancela, no pasa nada y la hoja sigue abierta. Si se compartió, la hoja se cierra. Si tampoco se puede copiar, un aviso en la hoja pide copiarlo a mano.
- El aviso "Copiado" usa la misma cápsula de vidrio que "Deshacer", 2 segundos.
