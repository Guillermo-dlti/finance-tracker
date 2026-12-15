# Diseño de la app (Fase 4: UX/UI)

Dirección: minimalista tipo Apple (iOS 26), monocromática con un solo acento verde olivo, modo oscuro automático. La referencia visual exacta son las pantallas en `private-samples/diseno/*.dc.html` (no versionadas porque llevan datos reales). Este documento es la fuente de reglas; las pantallas, la fuente de medidas.

## Principios

- Grises + un acento. El acento solo marca lo activo, los ingresos/reembolsos y la acción principal. Nada de colores por categoría.
- Sin emojis en ninguna parte. Íconos de línea (stroke 1.8, 24 px, esquinas redondeadas).
- Gastos en el color de texto normal, sin rojo. El rojo solo para "Te pasaste por $X".
- El número que importa, grande: Inicio y Presupuesto abren con "Te quedan".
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
| Pista de barras / chips inactivos | `#E3E3E8` | `#2C2C2E` |
| Acento | `#5A6B2E` | `#A4B46A` |
| Fondo suave del acento | `#E9ECDF` | `#2A2F1E` |
| Texto sobre acento | `#FFFFFF` | `#15190A` |
| Peligro (solo "te pasaste") | `#B3261E` | `#FF6961` |

Grises para categorías (de mayor a menor gasto): `#1C1C1E`, `#48484A`, `#8E8E93`, `#C2C2C7` en claro; invertidos en oscuro (`#F5F5F7`, `#AEAEB2`, `#636366`, `#48484A`). Reembolsado: `#D1D1D6` (claro) / `#3A3A3C` (oscuro).

Modo oscuro: `prefers-color-scheme`, todos los colores como variables CSS.

## Tipografía

- `-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif` (en iPhone es SF Pro).
- Números con `font-variant-numeric: tabular-nums`.
- Escala: cifra protagonista 50/56 bold, letter-spacing −1.5 px · título grande 34/41 bold · título de sección 20 bold · cuerpo 16–17 · secundario 13–15 · etiquetas de pestaña 10.

## Forma y espacio

- Márgenes laterales 20 px; separación entre bloques 20–22 px.
- Radios: tarjetas 16, controles segmentados 10 (pastilla interna 8), chips y botones pill 16–18, botón principal 27, hoja inferior 32.
- Filas de lista: 12–14 px de padding vertical, separador de 1 px entre filas, nunca después de la última.
- Toques de al menos 44 px.

## Componentes

- **Barra de pestañas flotante de cristal**: 4 pestañas (Inicio, Movimientos, Presupuesto, Ajustes), cápsula a 16 px de los bordes y 28 px del fondo (respetando la safe area), alto 62, fondo translúcido con `backdrop-filter: blur(24px) saturate(180%)` y `-webkit-backdrop-filter`, borde 1 px blanco translúcido, sombra suave. Pestaña activa en acento.
- **Botón + flotante**: círculo de 62 px junto a la barra, color acento. Abre el registro rápido.
- **Respaldo sin transparencia**: con `prefers-reduced-transparency` o sin soporte de `backdrop-filter`, fondo sólido de superficie.
- **Control segmentado** (tipo de movimiento, Resumen/Gráficas): pista gris, pastilla blanca con sombra leve.
- **Chips de filtro/categoría**: pill; activo en texto invertido (negro con letra blanca, en oscuro al revés).
- **Barra de progreso**: 6 px, pista gris, relleno acento.
- **Barra apilada de presupuesto**: 14 px, mide siempre "Puedes gastar"; hasta 3 categorías + "Otras" en grises, lo que queda en la pista. Sin etiquetas dentro: al tocar un segmento se resalta en acento y debajo se muestra "Categoría · $monto · % de lo que puedes gastar". Texto de ayuda "Toca la barra para ver cada categoría".
- **Hoja inferior** (registro rápido): sobre fondo oscurecido, vidrio claro, agarradera, "Cancelar" a la izquierda, botón Guardar ancho completo abajo.

## Estructura de pantallas

- **Inicio**: "Diciembre · te quedan", cifra grande, "$X por día · N días", barra de progreso con "Te costó $X / de $Y". Tarjeta "N por revisar" (solo si hay) que lleva a la bandeja. Cuentas (saldo; en crédito "por pagar" y "Pagas el …"). Recientes (3) con "Ver todos".
- **Movimientos**: título grande, pills de mes y cuenta, chips de tipo (Todos, Gastos, Ingresos, Reembolsos, Transferencias) desplazables, lista agrupada por día con encabezado en mayúsculas. Fila: descripción; debajo "Categoría · Cuenta"; monto a la derecha (ingresos en acento con +, transferencias en gris sin signo).
- **Registro rápido**: segmentado Gasto/Ingreso/Transferencia, monto grande centrado, chips de categoría (las más usadas + "Ver todas"), filas Cuenta/Fecha/Nota, Guardar.
- **Presupuesto**: título + mes + "Editar"; segmentado Resumen/Gráficas.
  - Resumen: "Te quedan" grande + por día, barra apilada, y secciones agrupadas: Cuánto puedes gastar (Ingresos planeados, − Ahorro, = Puedes gastar), Lo que llevas (Gastaste, − Te reembolsaron, = Te costó, = Te quedan en acento), Gastos fijos (cada fijo con estado "Ya cargado" / "Por cargar" / "Cargado y reembolsado", = Libre para lo demás), En qué se fue (todas las categorías con barrita gris proporcional y, si hubo reembolso, "Gastaste $X · te reembolsaron $Y"), Ahorro del mes.
  - Gráficas: chips Te costó / Gastaste / Reembolsos; barras horizontales por categoría en dos tonos (te costó en gris oscuro, reembolsado en gris claro); tendencia de 6 meses (ingresos en acento, te costó en gris).
- **Por revisar**: ya no es pestaña; se entra desde la tarjeta de Inicio. Mismo estilo de lista agrupada.
- **Ajustes**: pestaña propia (antes era el engrane de Inicio).
- **Detalle de cuenta** (`/cuentas/:id`, desde Inicio): saldo; en crédito, "Al corte" y "Periodo actual" con su rango de fechas; movimientos de la cuenta agrupados por día.
