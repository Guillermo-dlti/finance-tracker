# Plan: selector de mes y hoja de filtros

Reemplaza las pastillas con flechita ("Diciembre 2026 ⌄", "Todas las cuentas ⌄", "Categoría ⌄") de Movimientos y de Presupuesto (Gráficas) por un selector de mes en el encabezado y un botón que abre una hoja de filtros. Sigue las reglas de `docs/diseno.md` (grises + acento, hojas de vidrio, SegmentedControl, tarjetas de cuenta).

## Lo que hay hoy

| Pantalla | Mes | Cuenta | Otros | Dónde vive |
| --- | --- | --- | --- | --- |
| Movimientos | `<input type="month">` sin límites | una (`<select>`, incluye archivadas) | categoría (una, hoja), tipo (segmentado en la pantalla) | URL: `mes`, `cuenta`, `categoria`, `tipo` |
| Presupuesto · Resumen | solo el mes en curso, como subtítulo | — | — | — |
| Presupuesto · Gráficas | `<input type="month">` sin límites; mueve la ventana de 6 meses si sale de ella | una (`<select>`, activas) | — | estado del componente |

Ninguna otra pantalla usa `PillSelect`, `PillButton` ni `MonthPill`. "Cuenta para" del registro rápido (mes anterior para reembolsos) ya es un SegmentedControl y no cambia.

## Decisiones

- **Límites del mes**: los de hoy. Movimientos y Gráficas no tienen límites (el selector nativo dejaba cualquier mes), así que sus flechas nunca se deshabilitan. Resumen solo tiene el mes en curso: las dos flechas quedan deshabilitadas, la tira rebota con resistencia a los dos lados y el nombre no abre la hoja (no habría nada que elegir).
- **Un solo selector en Presupuesto**, bajo el título y arriba de Resumen / Gráficas. En Gráficas mueve el mes de las gráficas; en Resumen muestra el mes en curso. El mes de Gráficas pasa a vivir en `BudgetScreen` (sigue siendo estado, no URL) para que el selector del encabezado lo controle.
- **Varias cuentas y varias categorías**: hoy cada filtro permite una. Con tarjetas que se marcan y una lista con palomitas, elegir varias es lo natural (p. ej. "Crédito + Débito" sin efectivo). Ninguna elegida = todas. En la URL de Movimientos van separadas por coma (`cuenta=a,b`), así que los enlaces de una sola cuenta o categoría (Inicio, detalle de cuenta, "En qué se fue") siguen funcionando igual.
- **Cuentas en la hoja**: Movimientos muestra todas, las archivadas al final y atenuadas (hoy el `<select>` también las ofrece). Gráficas, las activas y las archivadas que ya estén elegidas (como hoy).
- **Puntito de "hay movimientos"** en la hoja del mes: una consulta pequeña por año, solo con la hoja abierta. Gráficas lo saca de `monthly_totals` (mes de presupuesto, lo mismo que grafica). Movimientos, de la fecha de los movimientos confirmados (una sola columna): con `monthly_totals` un sueldo de los últimos 5 días marcaba el mes siguiente y su propio mes quedaba sin puntito.
- **Ventana del mes de 184 px** (no 170): con "Septiembre 2026" a 17 px no quedaba lugar para que los vecinos se asomaran.
- **Chips activos**: cuentas (con el nombre corto de Inicio: el tipo, o el nombre si dos cuentas comparten tipo), luego categorías, luego tipo. Tocar uno lo quita.
- **Modo de selección** (Movimientos): mientras se seleccionan filas, el botón de filtros se oculta; solo queda "Listo".

## Etapas (un commit cada una, hechas)

1. **Plan**: este documento.
2. **Selector de mes** (`MonthStepper`):
   - Lógica pura en `src/components/monthStepper.ts` con pruebas: índice de mes, límites, anterior / siguiente, mapeo del arrastre (resistencia elástica en los límites), a qué mes va al soltar (40 px o jalón rápido), pose de cada mes según su distancia (escala y opacidad), celdas de la cuadrícula del año.
   - `MonthStepper.tsx`: flechas de 36 px, ventana de ~170 px con la tira y máscara, arrastre con pointer events (`setPointerCapture`, `touch-action: pan-y`), resorte de 480 ms con `--ease-card`, `onChange` solo al soltar. Hoja "Elige un mes" con año ‹ › y cuadrícula 3×4 (elegido con la lente del SegmentedControl, fuera de rango deshabilitado, puntito si hay datos). Movimiento reducido: sin resorte ni tira animada.
   - `useMonthsWithData(year)` en `src/data/totals.ts`.
   - Movimientos, Presupuesto (en lugar del subtítulo) y Gráficas lo usan. Se borra `MonthPill`.
3. **Botón y hoja de filtros**:
   - Lógica pura en `src/features/filters/filters.ts` con pruebas: leer y escribir la lista de la URL, chips activos, quitar un filtro, limpiar.
   - `FilterButton` (38 px, ícono de filtro, puntito de 9 px), `FilterSheet` ("Limpiar" / "Filtros" / "Listo", en vivo), `AccountChoice` (tarjeta en miniatura de ~96 px, anillo de 2.5 px y palomita), lista de categorías con palomitas, `FilterChips` (un renglón con scroll horizontal). `Sheet` acepta botones propios a la izquierda y a la derecha.
   - Movimientos: cuentas, tipo (el segmentado sale de la pantalla) y categorías; consulta con varias cuentas (`account_id` o `to_account_id`) y varias categorías. Estado vacío "Ningún movimiento con estos filtros" + "Limpiar filtros".
   - Gráficas: cuentas (filtra los totales antes de calcular). Se borran `PillSelect`, `PillButton` y sus estilos.
4. **Documentación**: "Selector de mes" y "Hoja de filtros" en `docs/diseno.md`; Movimientos y Presupuesto en la estructura de pantallas y en `docs/proyecto.md`.

Al final: `npm test`, `npm run build` y push a `main`.

## Qué probar en el iPhone

- Deslizar el mes de lado (y que un deslizamiento vertical haga scroll), jalón rápido, flechas, la hoja del mes y el puntito.
- Resumen: flechas deshabilitadas y rebote a los dos lados.
- Filtros en vivo, chips, "Limpiar", "Ver todos" desde Inicio con su chip.
