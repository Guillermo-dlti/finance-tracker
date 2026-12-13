# App de finanzas personales — Definición del proyecto

## Resumen

Una web app personal, instalable en el iPhone como PWA, para registrar gastos e ingresos, controlar un presupuesto mensual y ver a dónde se va el dinero. Las compras con Santander se importan solas desde los correos de notificación en Gmail.

- **Usuario:** por ahora una sola persona (el autor); no se publica en tiendas. Todo se diseña por usuario (user_id + RLS) para poder sumar después a otra persona con su propia cuenta y datos separados.
- **Objetivo:** saber cuánto gasto, en qué y con qué cuenta, sin capturar a mano cada compra con tarjeta.
- **Moneda:** pesos mexicanos (MXN) únicamente.

## Decisiones tomadas

| Tema | Decisión | Por qué |
| --- | --- | --- |
| Plataforma | PWA (web app agregada a la pantalla de inicio del iPhone desde Safari) | Sin cuenta de Apple Developer, sin vencer cada 7 días, se actualiza sola |
| Frontend | React + TypeScript con Vite | Ecosistema conocido; fácil de migrar a Expo después si se paga Apple |
| Backend y datos | Supabase: login, base de datos Postgres y seguridad por usuario | Nube con login sin montar servidor propio; plan gratuito suficiente |
| Hosting | Vercel (gratis), despliegue automático desde GitHub | Cada push publica la nueva versión |
| Importación de correos | Google Apps Script en la cuenta de Gmail | Sin OAuth, sin dominio ni servidor de correo; solo lee correos etiquetados |
| Banco | Santander (primer y único banco del MVP) | Es el banco que se usa y ya envía correo por movimiento |
| Equipo de desarrollo | Mac + VS Code + Claude Code | Este documento orienta a Claude Code |

## Alcance del MVP

El MVP cubre cuatro funciones: cuentas, movimientos, presupuesto y gráficas, más la importación desde Gmail.

**1. Cuentas y tarjetas**

- Crear cuentas de tipo efectivo, débito o crédito, con nombre y saldo inicial.
- Saldo actual calculado a partir de los movimientos.
- En tarjetas de crédito, el saldo es lo que se debe.
- La tarjeta de crédito guarda su día de corte (el 4 de cada mes) y muestra lo gastado en el periodo actual, del día 5 al 4 siguiente, que es lo que se paga el día 5.

**2. Movimientos**

Hay tres tipos de movimiento:

- **Gasto:** sale dinero de una cuenta.
- **Ingreso:** entra dinero a una cuenta.
- **Transferencia:** dinero que pasa de una cuenta a otra (por ejemplo, pagar la tarjeta de crédito desde débito). No cuenta como gasto ni como ingreso, así un pago de tarjeta no se cuenta doble.

Cada movimiento tiene monto, fecha, cuenta, categoría (solo gastos e ingresos), descripción o comercio y nota opcional. La captura manual debe tomar menos de 10 segundos: monto, categoría y guardar, con la fecha de hoy y la última cuenta usada como valores por defecto.

**3. Presupuesto mensual**

- Un límite mensual por categoría; cada mes empieza desde cero.
- Barra de avance por categoría: gastado contra límite.
- Aviso visual al llegar al 80 % y al pasar el 100 %.
- Vista opcional de acumulado: cuánto sobró o faltó por categoría sumando los meses anteriores del año. Solo informa; no cambia el límite del mes.

**4. Gráficas y resúmenes**

- Resumen del mes: ingresos, gastos y balance.
- Gasto por categoría del mes.
- Tendencia de gasto de los últimos 6 meses.
- Filtro por cuenta.

**5. Importación desde Gmail**

- Las compras con Santander llegan solas a una bandeja “Por revisar”.
- Ahí se confirman, se corrige la categoría o se descartan.
- Detalle en la sección del flujo de importación.

## Arquitectura general

```
Vercel ──sirve──▶ PWA (iPhone, React + TS) ──login──▶ Supabase Auth
                          │
                          └──lee/escribe──▶ Supabase Postgres ◀──guarda en "Por revisar"── import-email (Edge Function)
                                                                                                   ▲
Santander ──correo──▶ Gmail (etiqueta santander) ──▶ Apps Script (cada 10 min, con token) ─────────┘
```

La PWA y el Apps Script nunca hablan entre sí: los dos escriben en la misma base de datos de Supabase, la app directamente y el correo a través de la función import-email.

## Modelo de datos

Cinco tablas en Supabase. Todas llevan `user_id` y reglas de seguridad (RLS) para que solo el dueño lea y escriba sus datos.

| Tabla | Campos principales | Notas |
| --- | --- | --- |
| `accounts` | id, nombre, tipo (efectivo / débito / crédito), saldo inicial, terminaciones (lista de últimos 4 dígitos), archivada | Una cuenta puede tener varias terminaciones: la de débito usa la del número de cuenta en SPEI y transferencias, y la de la tarjeta física en compras |
| `categories` | id, nombre, tipo (gasto / ingreso), ícono, color | Se crean categorías por defecto al registrarse; editables |
| `transactions` | id, tipo (gasto / ingreso / transferencia), monto, fecha, cuenta, cuenta destino, categoría, descripción, nota, estado, origen, id del correo | Ver reglas abajo |
| `budgets` | id, categoría, mes, límite | Un límite por categoría y mes |
| `email_imports` | id, id del correo, asunto, estado (importado / no reconocido / sin cuenta), motivo, texto, movimiento, resuelto | Registro de cada correo que recibe `import-email`. El texto solo se guarda si falló, para corregir el lector |

Reglas de `transactions`:

- **Monto** siempre positivo en centavos (entero); el tipo decide si suma o resta.
- **Cuenta destino** solo en transferencias.
- **Estado:** confirmada, por revisar o descartada (en la base de datos: `confirmed`, `pending_review`, `discarded`). Solo las confirmadas cuentan en saldos, presupuesto y gráficas.
- **Origen:** `manual` o `gmail`.
- **Id del correo:** el ID del mensaje de Gmail, único. Evita duplicados si el script procesa un correo dos veces.
- **Comercio** (`merchant`): el comercio o la contraparte como lo escribió el banco; sirve para sugerir la categoría.
- **Posible duplicado** (`possible_duplicate_of`): el movimiento manual con la misma cuenta, monto y fecha que uno importado.
- El monto puede quedar vacío solo mientras está por revisar (pago de TDC, cuyo correo no trae monto).

## Flujo de importación desde Gmail

El Apps Script solo mueve correos; toda la interpretación vive en una función de Supabase dentro del repo. Así el script casi nunca cambia, y el lector de Santander se puede probar y corregir con Claude Code como cualquier otro código.

1. Santander envía el correo de la compra a Gmail.
2. Un filtro de Gmail le pone la etiqueta `santander` según el remitente.
3. Cada 10 minutos, el Apps Script busca correos con `label:santander` de los últimos 3 días (nunca antes de la fecha de inicio configurada). Gmail agrupa en un hilo los correos con el mismo asunto y las etiquetas son por hilo, así que decide mensaje por mensaje con la lista de IDs ya enviados, no por etiqueta.
4. Por cada correo, el script envía a la función `import-email` de Supabase el ID del mensaje, la fecha, el asunto y el cuerpo en texto. Se autentica con un token secreto guardado en las propiedades del script, nunca en el código.
5. La función valida el token y pasa el correo por el lector de Santander, que extrae monto, comercio, fecha, últimos 4 dígitos y si es cargo o abono.
6. Con los últimos 4 dígitos encuentra la cuenta y guarda el movimiento como `por_revisar`, con origen `gmail`. Si el ID del correo ya existe, no hace nada.
7. Sugiere la categoría: la última usada para ese mismo comercio, si existe.
8. Si todo salió bien, el script le pone la etiqueta `procesado` al hilo. Si el lector no reconoció el formato, le pone `santander-error` (gana sobre `procesado`), para verlo en Gmail; el texto recibido se ve en la app para corregir el lector. Las etiquetas son solo referencia visual.
9. En la app, la bandeja "Por revisar" muestra lo importado para confirmar, corregir o descartar.

Reglas para que no se complique después:

- **Un lector por banco**, en su propio archivo (`parsers/santander.ts`), con pruebas que usan correos reales de ejemplo con los datos sensibles tapados.
- **Nada entra directo a las finanzas:** todo pasa por "Por revisar".
- **Sin duplicados:** el ID del correo es único en la base de datos.
- **Los errores se ven:** un correo no reconocido queda marcado en Gmail, no se pierde.
- **El código del Apps Script también vive en el repo** (`apps-script/`), aunque se pegue a mano en Google.
- **Instalación paso a paso:** `docs/importacion-gmail.md`.

### Correos de Santander

Las cuentas iniciales son la tarjeta de crédito y la cuenta de débito. La de débito aparece con dos terminaciones distintas: la de la tarjeta física en compras y la del número de cuenta en SPEI y transferencias. El lector asigna cada movimiento a su cuenta por esas terminaciones, que se capturan en la app al dar de alta cada cuenta y nunca se escriben en el repo, porque el repo es público. Por la misma razón, los correos de prueba del lector usan datos inventados. Los avisos llegan de varias direcciones bajo `santander.com.mx` (`notificacion@operaciones…`, `santander@envio…` y `notificaciones@notificaciones…`; detalle en `docs/santander-emails.md`), así que el filtro de Gmail usa ese dominio.

| Tipo de correo | Cómo se reconoce | Datos que trae | Se guarda como |
| --- | --- | --- | --- |
| Compra con TDC | "se ha realizado una compra en el comercio" + "tarjeta de TDC" | Comercio, terminación de la tarjeta, monto, fecha `dd/mm/aaaa` y hora con segundos | Gasto en la TDC |
| Compra con débito | "PAGO/COMPRA CON TARJETA SANTANDER" + "tarjeta de débito" | Comercio, terminación de la tarjeta, monto, fecha y hora en el detalle de la operación | Gasto en débito |
| Abono SPEI | "ABONO VÍA SPEI" | Monto, terminación de la cuenta, fecha, hora, banco emisor, concepto | Ingreso en débito |
| Transferencia enviada | "CONFIRMACIÓN DE TRANSFERENCIA" | Terminación de la cuenta origen, cuenta y banco destino, importe, fecha, hora, referencia | Gasto en débito (las cuentas destino conocidas son de terceros) |
| Pago de TDC propia | Asunto "Pago de tarjeta de crédito propias." | Tarjeta pagada, fecha en palabras, hora, referencia; no trae monto | Transferencia de débito a TDC; el monto se sugiere con el saldo del periodo y se confirma en "Por revisar" |

Detalles que el lector debe cubrir:

- La moneda aparece como `MXN` o `MXP`; las dos son pesos.
- Montos con separador de miles (`$1,234.56`).
- Dos formatos de fecha: `11/12/2026` y `05 de Diciembre del 2026`.
- Los correos son HTML; el Apps Script manda el cuerpo en texto plano y la función trabaja sobre ese texto.

## Pantallas

La app tiene cinco pantallas, con navegación por pestañas abajo, pensada para usarse con una mano en el iPhone.

| Pantalla | Qué muestra | Acciones |
| --- | --- | --- |
| Inicio | Balance del mes, gasto contra presupuesto total, últimos movimientos, contador de "Por revisar" | Botón grande "+" para registrar |
| Movimientos | Lista por fecha, filtros por cuenta, categoría y mes | Editar, borrar, buscar |
| Por revisar | Movimientos importados de Gmail | Confirmar, cambiar categoría, descartar |
| Presupuesto | Barra por categoría: gastado / límite | Editar límites del mes |
| Gráficas | Gasto por categoría, tendencia de 6 meses | Cambiar mes y cuenta |

Ajustes (cuentas, categorías, cerrar sesión) se abre desde Inicio. El registro rápido es una hoja que sube desde abajo, no una pantalla aparte.

## Fases de desarrollo

Son cinco fases en orden. Excepción: la Fase 3 se hizo antes que la Fase 2, para dejar de capturar a mano las compras con tarjeta lo antes posible. Cada una termina con algo que ya se puede usar en el iPhone, y no se empieza la siguiente hasta cumplir su criterio de "listo".

1. **Fase 0: Base.** Repo en GitHub, proyecto Vite + React + TypeScript, Supabase conectado, login con correo, despliegue en Vercel y manifest PWA.
   - Listo cuando: la app abre desde el ícono en la pantalla de inicio del iPhone, en pantalla completa, y se puede iniciar sesión.
2. **Fase 1: Cuentas y movimientos.** Tablas y reglas de seguridad, categorías por defecto, CRUD de cuentas, registro rápido, lista de movimientos y saldos.
   - Listo cuando: se usa una semana registrando todo a mano y los saldos cuadran con el banco.
3. **Fase 2: Presupuesto y gráficas.** Límites por categoría, barras de avance, avisos al 80 % y 100 %, y las gráficas.
   - Listo cuando: al final del mes se puede ver en qué se gastó y si se respetó el presupuesto.
4. **Fase 3: Importación desde Gmail.** Lector de Santander con pruebas, función `import-email`, Apps Script, filtro de Gmail y bandeja "Por revisar".
   - Listo cuando: una compra con tarjeta aparece en "Por revisar" en menos de 15 minutos, sin duplicados.
5. **Fase 4: Pulido.** Modo oscuro, funcionamiento sin conexión para registrar y sincronizar después, exportar a CSV.
   - Listo cuando: lo que se decida al terminar la fase 3.

## Fuera de alcance

Esto no entra en el MVP, para que el proyecto se pueda terminar:

- Otros bancos distintos de Santander.
- Varias monedas.
- Compartir la app con otras personas.
- App nativa en el App Store.
- Leer fotos de tickets o importar estados de cuenta en PDF.
- Inversiones, metas de ahorro y meses sin intereses.

## Preguntas abiertas

- [ ] El 5 de enero, al pagar la TDC, revisar si llega un correo de cargo en débito con el monto. Si llega, se agrega al lector y el pago se importa completo.
- [ ] Ejemplo de retiro en cajero, cuando haya uno.
