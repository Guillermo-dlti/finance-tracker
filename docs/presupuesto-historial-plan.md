# Plan: límites del selector de mes y meses pasados en Presupuesto

## Lo que hay hoy

- Movimientos y Gráficas: `MonthStepper` sin límites (cualquier mes, también futuros).
- Presupuesto · Resumen: solo el mes en curso (`min = max = mes actual`); "Editar" siempre visible.
- `budgetTicket` recibe `month` y `today`. Con el mes en curso no cambia nada. Dos cosas suponen que el mes sigue abierto: los gastos fijos "Por cargar" (cuentan como apartado y restan a "Te quedan") y los días que quedan / por día (salen de `today`). Las Edge Functions solo lo llaman con el mes en curso.

## Decisiones

- **Rango**: máximo el mes actual; mínimo el mes más antiguo entre la fecha del movimiento más antiguo (cualquier estado) y el mes de presupuesto más antiguo de `monthly_totals` (un reembolso de enero que cuenta para diciembre hace que diciembre exista). Sin movimientos, el mes actual. Dos consultas de una fila, en caché. Mientras cargan, sin mínimo (no parpadea una flecha deshabilitada).
- **Un solo mes en Presupuesto**, en la URL (`?mes=AAAA-MM`, como Movimientos): Resumen y Gráficas comparten el selector. Tocar la pestaña abre `/presupuesto`, o sea el mes actual; regresar con "atrás" desde Movimientos ("En qué se fue") conserva el mes. Cambiar Resumen / Gráficas conserva el mes.
- **Mes cerrado** (`month < mes de today`) en `budgetTicket`: lo que no se cargó de un fijo ya no está "por pagar": `pendingCents = 0` y va en `missedCents` (nuevo). Así no suma a "Apartado" ni a "Fijos", no aparece en la barra y "Te quedan" = Puedes gastar − Te costó, igual que el resultado del anillo. `daysLeft` y `perDayCents` = 0. El mes en curso da exactamente lo mismo que hoy (las pruebas existentes no cambian).
- **Resultado final**: `monthRing` gana `result` (`Ahorraste` / `Te pasaste` en centavos, solo en meses pasados); su tercera mini tarjeta sale de ahí. El hero de Resumen en un mes pasado usa `result`: etiqueta, monto (coral si te pasaste) y "N% del presupuesto" (`centerDetail`). Sin puntito de ritmo, sin "por día", sin aviso de 80 %.
- **Textos de mes pasado**: "Lo que llevas" → "Lo que gastaste", y su última línea es el resultado. Gastos fijos: "No se cargó" (nada cargado) o "Se cargó $X de $Y" (cargado en parte); "Ya cargado" y "Cargado y reembolsado" igual.
- **Solo lectura**: en un mes pasado no hay "Editar" ni "Configurar presupuesto". Los enlaces de "En qué se fue" siguen abriendo Movimientos de ese mes.
- **Sin presupuesto guardado** en un mes pasado: "No tenías presupuesto en septiembre de 2026." y, si hubo movimientos, "Lo que te costó" (Gastaste − Te reembolsaron = Te costó) y "En qué se fue". Nunca se copia una configuración a un mes pasado (ya era así).
- **Ahorro del año**: totales de enero a diciembre de ese año (o al mes actual si es el año en curso). "En 2026 llevas…" en el año en curso, "En 2025 ahorraste…" en uno pasado.

## Etapas (un commit cada una, hechas)

1. **Plan**: este documento.
2. **Límites del selector**: `useMonthRange()` en `src/data/totals.ts`; Movimientos y Gráficas pasan `min` / `max`.
3. **Cálculos de mes cerrado**: `budgetTicket` / `fixedCosts` con mes cerrado, `fixedStatus` con "No se cargó", `result` en `monthRing`. Pruebas con datos inventados: mes pasado con fijo sin cargar y cargado en parte, mes en curso igual.
4. **Resumen con meses pasados**: mes en la URL, selector con el rango, solo lectura, hero de resultado, estado sin presupuesto. Pruebas de la pantalla: mes pasado con y sin presupuesto, fijo no cargado, mes actual igual.
5. **Documentación**: `docs/diseno.md` y `docs/proyecto.md`.

Al final: `npm test`, `npm run build` y push a `main`.
