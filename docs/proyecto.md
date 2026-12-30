# Stack — Definición del proyecto

## Resumen

**Stack** es una web app personal, instalable en el iPhone como PWA, para registrar gastos e ingresos, controlar un presupuesto mensual y ver a dónde se va el dinero. Las compras con Santander se importan solas desde los correos de notificación en Gmail, y los pagos con Apple Pay llegan además desde una automatización de Atajos del iPhone, sin duplicarse.

- **Usuario:** por ahora una sola persona (el autor); no se publica en tiendas. Todo se diseña por usuario (user_id + RLS) para poder sumar después a otra persona con su propia cuenta y datos separados.
- **Objetivo:** saber cuánto gasto, en qué y con qué cuenta, sin capturar a mano cada compra con tarjeta.
- **Moneda:** pesos mexicanos (MXN) únicamente.
- **Nombre e ícono:** la app se llama "Stack" (antes "Finanzas"). El ícono son tres tarjetas apiladas, la de enfrente en el acento; reglas en `docs/diseno.md` ("Ícono de la app").

## Decisiones tomadas

| Tema | Decisión | Por qué |
| --- | --- | --- |
| Plataforma | PWA (web app agregada a la pantalla de inicio del iPhone desde Safari) | Sin cuenta de Apple Developer, sin vencer cada 7 días, se actualiza sola |
| Frontend | React + TypeScript con Vite | Ecosistema conocido; fácil de migrar a Expo después si se paga Apple |
| Backend y datos | Supabase: login, base de datos Postgres y seguridad por usuario | Nube con login sin montar servidor propio; plan gratuito suficiente |
| Hosting | Vercel (gratis), despliegue automático desde GitHub | Cada push publica la nueva versión |
| Importación de correos | Google Apps Script en la cuenta de Gmail | Sin OAuth, sin dominio ni servidor de correo; solo lee correos etiquetados |
| Segunda vía de entrada | Automatizaciones de Atajos del iPhone que llaman a la función `ingest-event` con un token personal | El pago con Apple Pay llega al instante; el correo lo confirma después sin duplicarlo |
| Banco | Santander (primer y único banco del MVP) | Es el banco que se usa y ya envía correo por movimiento |
| Equipo de desarrollo | Mac + VS Code + Claude Code | Este documento orienta a Claude Code |

## Alcance del MVP

El MVP cubre cuatro funciones: cuentas, movimientos, presupuesto y gráficas, más la importación desde Gmail. La Fase 6 suma notificaciones push, la Fase 7 cuentas con personas y la Fase 9 los Atajos de iPhone como segunda vía de entrada.

**1. Cuentas y tarjetas**

- Crear cuentas de tipo efectivo, débito o crédito, con nombre y "Saldo al empezar a registrar" (el saldo antes del primer movimiento que se captura; en crédito, lo que se debía).
- Saldo actual calculado a partir de los movimientos.
- En tarjetas de crédito, el saldo es lo que se debe.
- La tarjeta de crédito guarda su día de corte (el 4 de cada mes) y muestra lo gastado en el periodo actual, del día 5 al 4 siguiente, que es lo que se paga el día 5.

**2. Movimientos**

Hay tres tipos de movimiento:

- **Gasto:** sale dinero de una cuenta.
- **Ingreso:** entra dinero a una cuenta.
- **Transferencia:** dinero que pasa de una cuenta a otra (por ejemplo, pagar la tarjeta de crédito desde débito). No cuenta como gasto ni como ingreso, así un pago de tarjeta no se cuenta doble.

Cada movimiento tiene monto, fecha, cuenta, categoría (solo gastos e ingresos), descripción o comercio y nota opcional. La captura manual debe tomar menos de 10 segundos: monto, categoría y guardar, con la fecha de hoy y la última cuenta usada como valores por defecto. El monto se escribe con un teclado numérico propio (dígitos, punto y borrar; máximo 9 enteros y 2 decimales) y la categoría se elige en una hoja con las 5 más recientes arriba y todas abajo en orden alfabético.

En Movimientos, deslizar una fila a la izquierda la borra con un aviso "Movimiento borrado · Deshacer" de 5 segundos: el borrado real se hace al desaparecer el aviso (o en cuanto la app pasa a segundo plano). "Seleccionar" permite elegir varios para cambiarles la categoría (solo si todos son gastos o todos ingresos) o borrarlos. Los borrados sin deshacer (el botón de la hoja de edición y el borrado múltiple) piden mantener presionado.

Los ingresos tienen además:

- **"Cuenta para"**: el mes de presupuesto al que pertenecen. Se propone solo (ver Reglas de cálculo) y se corrige con un selector de dos meses, tanto al registrar como en "Por revisar".
- **"Repartir reembolso"** (solo reembolsos, opcional): entre qué categorías de gasto se reparte y cuánto a cada una, por ejemplo $1,500 = $748 GYM + $752 Entretenimiento. Si sobra después de repartir, **"Mandar lo que sobra a…"** (lo marcado al capturar o al revisar) lo guarda en el mismo movimiento con la categoría de ingreso que elijas, por defecto "Otros ingresos", y su propio "Cuenta para"; con $300 y $259 repartidos, $41 cuentan como ingreso. O puede quedar como **"Sin asignar"**: se resta del total del mes, pero de ninguna categoría. Sin nada repartido, todo queda "Sin asignar".

Una categoría de ingreso puede marcarse **"Es reembolso"**. La categoría por defecto "Reembolso" viene marcada.

Las categorías se distinguen por nombre, no por color ni emoji. Las columnas `icon` y `color` siguen en la base de datos con sus valores por defecto, pero la app ya no las lee ni las escribe.

Una categoría de gasto puede marcarse **"Es gasto fijo"** (renta, suscripciones…). Su monto mensual planeado se captura en el presupuesto de cada mes.

**3. Presupuesto mensual**

Un solo presupuesto total por mes, no uno por categoría.

En toda la app se usan tres términos, y siempre se muestra la cuenta completa, no solo el resultado:

- **Gastaste:** gastos brutos del mes.
- **Te reembolsaron:** reembolsos del mes.
- **Te costó:** Gastaste − Te reembolsaron. Es lo que cuenta contra el presupuesto, el ahorro y los límites.

- **Ingresos planeados:** lista editable de fuentes con su monto mensual (por ejemplo "Sueldo" y "Apoyo familiar").
- **Ahorro:** un porcentaje de los ingresos planeados, elegido con un slider.
- **Presupuesto del mes** = ingresos planeados − ahorro.
- **Configuración por mes:** fuentes, porcentaje y límites se guardan para cada mes. Cambiarlos no altera los meses pasados. Un mes nuevo copia la configuración del último mes configurado.
- **Gastos fijos:** monto mensual planeado de cada categoría fija (se guarda por mes, con los límites). Por cada fija:
  - **Por pagar** = máx(0, planeado − Gastaste en la categoría). Se usa el gasto bruto: un fijo reembolsado ya está pagado.
  - **Apartado** = Te costó + Por pagar. Así "Libre para lo demás" es real desde el día 1, y si te reembolsan un fijo su parte se libera.
  - En la lista se muestra "Ya cargado" cuando ya no falta nada por pagar, "Cargado y reembolsado" si además tuvo reembolso, o "Por cargar" (con "$X de $Y" si va a medias; "Sin monto planeado" si no hay monto). A la derecha va lo apartado.
  - Ejemplo: GYM planeado $599. Antes de pagarlo aparta $599 y faltan $599; pagado, aparta $599 y faltan $0; si pagaste $748 y te los reembolsaron completos, aparta $0 y faltan $0.
- **Límites por categoría (opcionales):** solo en las categorías de gasto no fijas que se elijan, con su propia barra y avisos sobre lo que te costó.
- **Avisos** al llegar al 80 % y al pasar el 100 %, tanto del presupuesto total como de cada límite.

La pantalla Presupuesto es un desglose tipo ticket del mes en curso, con cada operación visible. Con el selector de mes se ven también los meses pasados (desde el del movimiento más antiguo), de solo lectura: el resultado final ("Ahorraste" o "Te pasaste" contra lo que podías gastar) en lugar de "Te quedan" y el por día, y los fijos que no se cargaron dicen "No se cargó" y no apartan nada. Un mes pasado sin presupuesto lo dice y muestra lo que te costó.

```
PRESUPUESTO                       GASTOS FIJOS (si hay categorías fijas)
  Ingresos planeados  $40,000       Casa  $12,000 planeado · Ya cargado
− Ahorro (20 %)       −$8,000       Puedes gastar         $32,000
= Puedes gastar       $32,000     − Fijos                −$12,600
                                  = Libre para lo demás   $19,400
LO QUE LLEVAS                     AHORRO DEL MES
  Gastaste            $21,500       Ingresos reales       $40,000
− Te reembolsaron     −$1,500     − Te costó             −$20,000
= Te costó            $20,000     = Ahorraste             $20,000
[Casa|Comida|Otras|░░|Te quedan $11,400]   Meta $8,000 · vas $12,000 arriba
  Te quedan $11,400 · $633 por día (o "Te pasaste por $X")

¿EN QUÉ SE FUE?
  ● Casa                      $12,000 ›
  ● Comida   $4,950 − $750 = $4,200 ›
  ● Otras (5)                     $1,700 ⌄
  Reembolsos sin asignar: −$500
```

- **Fijos** = suma de lo apartado por cada fija.
- **Te quedan** = Puedes gastar − Te costó − Fijos por pagar, y cuánto toca por día en lo que resta del mes (contando hoy). Si Te costó pasa lo que puedes gastar: "Te pasaste por $X".
- **Barra apilada**: siempre mide "Puedes gastar". Lleva como máximo 4 segmentos en tonos de gris: las 3 categorías que más te costaron y "Otras" con el resto, sin etiquetas dentro. Cada segmento es un botón: al tocarlo se resalta en acento y debajo aparece "Categoría · $monto · N % de $Y" (al abrir queda el primero seleccionado). Luego los fijos por pagar rayados en gris y lo que queda como pista vacía. Los reembolsos no se dibujan: el área de gasto mide lo que te costó, repartida entre las categorías según lo que costó cada una. Si te pasas, la barra queda llena y debajo aparece una barra roja proporcional con "Te pasaste por $X" (o "Con los fijos por pagar te pasarías por $X").
- **¿En qué se fue?**: lista de todas las categorías de mayor a menor "te costó", con barrita gris proporcional y monto ("$gastado − $reembolsado = $te costó" si tuvo reembolso). "Otras" se expande. Tocar una categoría abre Movimientos filtrado por esa categoría y mes. Los reembolsos sin asignar van como una línea al final.
- Avisos al 80 % y al pasar el 100 % de lo que puedes gastar (contando los fijos por pagar), y de cada límite.
- Límites por categoría y ahorro del año: en Resumen, una línea "En {año} llevas $X ahorrado · meta $Y" (el total solo suma los meses con configuración) que lleva a la gráfica de Gráficas.

**4. Gráficas y resúmenes**

- Resumen del mes en Inicio: el resumen del presupuesto con los tres términos ("Gastaste − te reembolsaron = te costó de $X"), y la barra de progreso "Te costó $X de $Y" con "Te quedan $X · $Y por día" o "Te pasaste por $X". Si hay movimientos por revisar, una tarjeta lleva a la bandeja.
- Por categoría del mes, en barras horizontales, con selector **Te costó | Gastaste | Reembolsos**. En "Te costó" cada barra muestra en dos tonos lo que pagaste tú (gris oscuro) y lo reembolsado (gris claro), con el texto "$gastado − $reembolsado = $te costó". En "Reembolsos" aparece también "Sin asignar". Debajo, la cuenta del mes: Gastaste − te reembolsaron = te costó.
- Tendencia de ingresos y "te costó" de los últimos 6 meses.
- Ahorro del año: una barra por mes con lo que ahorraste (los meses con pérdida bajan de la línea de cero) y la meta de ese mes como marca punteada; los meses sin presupuesto no llevan meta y el mes en curso va rayado. Tocar un mes muestra "Ahorraste $X · meta $Y".
- Filtro de mes y de cuenta (por categoría y tendencia).
- Gráficas dibujadas a mano, sin librería: son gráficas sencillas, así no crece el peso de la PWA y se adaptan al toque y a los estilos de la app.

**Reglas de cálculo** (presupuesto, ahorro, gráficas y resúmenes):

- Solo cuentan los movimientos confirmados.
- Las transferencias no cuentan como gasto ni como ingreso, así que el pago de la TDC no se cuenta.
- Cada movimiento cuenta en su **mes de presupuesto**:

| Movimiento | Mes por defecto | Opciones de "Cuenta para" |
| --- | --- | --- |
| Gasto (también con TDC) | El de su fecha, que es el día de la compra | Sin selector |
| Ingreso | El de su fecha; si llega en los últimos 5 días del mes, el mes siguiente (el sueldo llega el último día hábil y es para el mes siguiente) | Su mes / mes siguiente |
| Reembolso | El de su fecha | Mes anterior / su mes (para alinearlo con el gasto que cubre) |

- **Cuentas con personas** (Fase 7; detalle en la sección 7):

| Caso | Al anotarlo | Al pagarse |
| --- | --- | --- |
| Gasto compartido (alguien te debe parte) | El gasto cuenta completo en su categoría | El pago entra como reembolso repartido a la categoría del gasto, así que baja "Te costó" en el mes del pago (o el anterior, con "Cuenta para") |
| Préstamo que haces | Un gasto en **Préstamos** que la persona te debe completo | Un reembolso repartido a Préstamos; pagado todo, se anula |
| Lo que tú debes: "Un gasto mío" | Queda pendiente y no toca el presupuesto | El pago es un gasto en la categoría que elegiste al anotarla y cuenta |
| Lo que tú debes: "Me prestaron dinero" | Queda pendiente y no toca el presupuesto | El pago va a **Pago de deuda** y no cuenta |
| Deuda sin movimiento (te deben algo que nunca pasó por la app) | No toca el presupuesto | El cobro va a **Cobro de deuda** y no cuenta como ingreso |

  "Cobro de deuda" y "Pago de deuda" mueven el saldo de la cuenta, pero no cuentan en presupuesto, ahorro, gráficas ni avisos: su origen nunca pasó por el presupuesto, así que contarlas inflaría el ahorro o bajaría "Te costó" sin un gasto detrás.
- **Reembolsos** (ingresos en una categoría "Es reembolso"): no cuentan como ingreso. Se restan de lo gastado del mes (Te costó = Gastaste − Te reembolsaron) y cada parte repartida se resta de su categoría en las gráficas, en su límite y en lo apartado de su gasto fijo (no en lo que falta por pagar, que va por lo gastado). Lo no repartido ("Sin asignar") solo baja el total.
- El mes de presupuesto solo afecta presupuesto, ahorro, gráficas y el resumen de Inicio. La lista de movimientos y los saldos van por fecha.

Ejemplo: pago $1,000 de gasolina con la TDC; me depositan los $1,000 al débito como reembolso repartido completo a Gasolina; a fin de mes pago la TDC desde débito con una transferencia. El gasto y el reembolso se anulan, así que la gasolina no mueve el presupuesto ni el ahorro, y la transferencia no cuenta. Los saldos cuadran: la TDC queda en $0 y el débito sin cambio neto.

**5. Importación desde Gmail**

- Las compras con Santander llegan solas a una bandeja “Por revisar”.
- Ahí se confirman, se corrige la categoría o se descartan, con botones o deslizando (a la derecha confirma, a la izquierda descarta). "Confirmar todos (N)" confirma de una vez las tarjetas que tienen monto y categoría en pantalla (con lo que hayas cambiado en ellas aunque no las confirmaras), menos las marcadas como posible duplicado y las que preguntan "¿Es el pago de…?".
- Los correos que el lector no reconoce y los ignorados se ven aparte, en Más → Correos de Gmail.
- Detalle en la sección del flujo de importación.

**6. Notificaciones push**

- Web Push estándar con claves VAPID. En el iPhone necesita iOS 16.4 o posterior y la app abierta desde la pantalla de inicio.
- Avisos, cada uno con su interruptor en Más → Notificaciones:
  - nuevo movimiento por revisar;
  - correo no reconocido;
  - presupuesto al 80 % y al pasar el 100 % de "Puedes gastar" (contando los fijos por pagar), una vez por umbral y por mes;
  - "Mañana corta tu tarjeta" y "Hoy toca pagar tu tarjeta · $X";
  - resumen semanal el domingo;
  - "Tu presupuesto de {mes} está listo" el día 1.
- "Ocultar montos en notificaciones" quita las cantidades de los textos.
- Los automáticos salen entre las 8:00 y las 22:00, hora de Ciudad de México. Al tocar un aviso se abre la pantalla que corresponde.
- Detalle e instalación: `docs/notificaciones.md`.

**7. Cuentas con personas**

- **Personas** (Más → Personas): se crean, se editan y se archivan (no se borran). Son solo nombres para llevar cuentas; no son usuarios ni ven nada. Cada una muestra su saldo: "Te debe $X", "Le debes $X", "Están a mano" o "Te debe $X · le debes $Y" (no se compensan solas: cada deuda se salda con su propio pago).
- **"¿Alguien te debe parte?"** al registrar o editar un gasto: una o varias personas, cada una con su monto, y "Dividir en partes iguales" entre tú y ellas (los centavos que sobran te tocan a ti). Lo que deben no puede pasar del gasto.
- **"Le presté"** abre el registro como gasto en Préstamos con la persona debiendo el total.
- **"Anotar deuda"** sin movimiento: "Te debe" o "Le debes", monto, descripción y fecha. En "Le debes" se elige a fuerza "¿Qué fue?": "Un gasto mío" (con categoría de gasto) o "Me prestaron dinero". La hoja dice qué pasará en el presupuesto al pagarla.
- **Pagos:** un ingreso puede pagar varias deudas de una persona, aunque sean de distinto tipo. Se reparte solo de la más vieja a la más nueva y la última puede quedar a medias; se pueden marcar, desmarcar y cambiar los montos. Cada parte sigue la regla de su deuda (tabla de "Reglas de cálculo"), así que la categoría y el reparto del reembolso se ponen solos.
- **Sobrante:** si el pago es mayor que las deudas, lo demás se guarda en el mismo movimiento con la categoría de ingreso que elijas (por defecto "Otros ingresos") y su propio "Cuenta para". Deudas + sobrante siempre suman el pago.
- **Si tú debes,** un gasto paga deudas de una sola clase (gasto tuyo o dinero que te prestaron), de la más vieja a la más nueva.
- **En Por revisar**, un ingreso que coincide con una deuda abierta (por remitente recordado, por lo pendiente de una deuda o por el total que te debe esa persona) pregunta "¿Es el pago de {nombre}? · $X de $Y pendientes". "Sí, ligar" lo confirma como ese pago; "No" quita la pregunta. Si sobra dinero, "Sí, ver reparto" abre el reparto para elegir su categoría. Lo mismo, sin sobrante, para una transferencia enviada contra lo que tú debes.
- **"Es un pago de una persona"** en cualquier ingreso por revisar, si alguien te debe: abre el reparto con la persona del remitente recordado (o la única que te debe) y al guardar confirma el movimiento.
- **Remitente recordado:** al ligar a una persona un movimiento con remitente (con "Sí, ligar" o desde "Pago de deuda"), el interruptor "Recordar esta cuenta para {persona}" decide si se recuerda ese remitente para ella. Viene encendido, salvo que el remitente ya esté recordado para otra persona (encenderlo lo pasa a esta) o ya tenga movimientos confirmados que no son pagos de deudas, como una mesada; entonces viene apagado con una nota que lo explica. En Editar persona se puede olvidar.
- **Borrar:** un gasto cuyas partes ya tienen pagos no se borra hasta quitar esos pagos; si no tienen, sus deudas se van con él. Borrar un pago reabre la deuda.

**8. Atajos de iPhone**

- Segunda vía de entrada, junto a los correos: automatizaciones de Atajos que mandan un JSON a la función `ingest-event`. La primera fuente es **Wallet** (la automatización "Transacción", al pagar con Apple Pay); **Notificación** (avisos de la app de Santander) se recibe y se guarda, pero no tiene lector todavía.
- Cada automatización se autentica con un **token personal** que se crea en Más → Atajos de iPhone: se muestra una sola vez y se puede revocar.
- **Tarjetas en Wallet:** el nombre de la tarjeta que manda el atajo se liga a una cuenta. Sin ese mapeo, el pago llega sin cuenta y se elige en Por revisar; al confirmar, el mapeo se guarda solo (se puede rechazar, y uno existente solo cambia si se pide).
- **Sin duplicados entre fuentes:** el mismo pago que llega por Wallet y por correo queda como un solo movimiento (regla en "Flujo desde Atajos de iPhone").
- Por revisar dice por dónde llegó cada movimiento: "Correo", "Wallet" o "Notificación" (todas, si fueron varias).
- Pasos para armar la automatización: `docs/atajos.md`.

## Arquitectura general

```
Vercel ──sirve──▶ PWA (iPhone, React + TS) ──login──▶ Supabase Auth
                          │
                          └──lee/escribe──▶ Supabase Postgres ◀──guarda en "Por revisar"── import-email (Edge Function)
                                                                                                   ▲
Santander ──correo──▶ Gmail (etiqueta santander) ──▶ Apps Script (cada 10 min, con token) ─────────┘

iPhone (Atajos: Wallet) ──JSON + token──▶ ingest-event (Edge Function) ──guarda en "Por revisar"──▶ Supabase Postgres

pg_cron (cada hora) ──▶ notify (Edge Function) ──Web Push──▶ service worker de la PWA ──▶ notificación
import-email ─────────────┘
```

La PWA, el Apps Script y los Atajos nunca hablan entre sí: todos escriben en la misma base de datos de Supabase, la app directamente, el correo a través de la función import-email y los Atajos a través de ingest-event. Las dos funciones guardan los movimientos con la misma función SQL (`ingest_transaction`), que evita duplicados entre fuentes. Las notificaciones salen de la función `notify`, que el programador de Supabase llama cada hora, y de `import-email` e `ingest-event` al crear un movimiento.

## Modelo de datos

Diecisiete tablas en Supabase. Todas llevan `user_id` y reglas de seguridad (RLS) para que solo el dueño lea y escriba sus datos.

| Tabla | Campos principales | Notas |
| --- | --- | --- |
| `accounts` | id, nombre, tipo (efectivo / débito / crédito), saldo inicial, terminaciones (lista de últimos 4 dígitos), archivada | Una cuenta puede tener varias terminaciones: la de débito usa la del número de cuenta en SPEI y transferencias, y la de la tarjeta física en compras |
| `categories` | id, nombre, tipo (gasto / ingreso), ícono, color, es reembolso, es fija, uso (`role`) | Se crean categorías por defecto al registrarse; editables. "Es reembolso" solo en categorías de ingreso; "es fija" solo en categorías de gasto. `role` marca las de sistema: `loans` (Préstamos, gasto) y `debt_settlement` (Cobro de deuda, ingreso; Pago de deuda, gasto). Se renombran, pero no se borran ni cambian de uso, y no pueden ser reembolso ni fijas |
| `transactions` | id, tipo (gasto / ingreso / transferencia), monto, fecha, cuenta, cuenta destino, categoría, descripción, nota, estado, origen, id del correo, mes de presupuesto, reparto del reembolso, concepto | Ver reglas abajo |
| `budget_months` | id, mes (día 1), porcentaje de ahorro | Una fila por mes configurado |
| `budget_income_sources` | id, mes, nombre, monto | Fuentes de ingreso planeado de ese mes |
| `budget_category_limits` | id, mes, categoría (de gasto), límite | Límites opcionales de ese mes. En una categoría fija, es su monto mensual planeado |
| `email_imports` | id, id del correo, asunto, estado (importado / no reconocido / sin cuenta / ignorado), motivo, texto, movimiento, resuelto | Registro de cada correo que recibe `import-email`. El texto solo se guarda si falló, para corregir el lector; de los ignorados solo el asunto y la fecha |
| `push_subscriptions` | id, endpoint, claves p256dh y auth, dispositivo, última vez vista | Una por usuario y dispositivo, única por endpoint |
| `notification_preferences` | usuario, un interruptor por tipo de aviso, ocultar montos | Una fila por usuario; sin fila, todo encendido y con montos |
| `notification_log` | id, tipo, periodo, enviada | Avisos que no se repiten (umbrales, tarjeta, semanal, inicio de mes); único por tipo y periodo. La app solo lo lee |
| `people` | id, nombre, archivada | Nombre único por usuario, sin importar mayúsculas |
| `person_senders` | remitente (en minúsculas), persona | Remitentes recordados para sugerir pagos; uno por remitente |
| `debts` | id, persona, dirección (te debe / le debes), monto, descripción, fecha, movimiento, tipo de lo que debes (`expense` / `borrowed`), categoría | Ver reglas abajo |
| `debt_payments` | id, deuda, movimiento, monto | Lo que un movimiento confirmado paga de una deuda. Se borra con el movimiento |
| `api_tokens` | id, etiqueta, hash del token, creado, último uso, revocado | Tokens personales de los Atajos. Solo se guarda el sha256; la app no puede leerlo ni crear filas directo (usa `create_api_token`), solo revocar. Revocar es definitivo |
| `wallet_cards` | id, nombre de la tarjeta en Wallet, cuenta | Una por tarjeta, sin importar mayúsculas, acentos, espacios ni símbolos |
| `ingest_events` | id, token, fuente, recibido, fecha, monto, comercio, tarjeta, texto, estado (creado / duplicado / error), motivo, movimiento, JSON recibido | Registro de cada petición autenticada a `ingest-event`. El JSON solo se guarda si hubo error |

Además:

- La función `ensure_budget_month(mes)` copia al mes pedido la configuración del último mes anterior que tenga una. Si el mes ya tiene configuración, no hace nada. La app solo la llama para el mes en curso.
- `ensure_budget_month_for_user(usuario, mes)` hace la misma copia para un usuario dado; solo la puede llamar `service_role` (la función `notify`, antes del aviso de inicio de mes).
- `notify_hourly()` llama a `notify` con `pg_net`, leyendo su URL y su token de Supabase Vault. pg_cron la corre cada hora (job `notify-hourly`).
- La función `effective_budget_month` calcula el mes de presupuesto de un movimiento según las reglas de cálculo.
- La vista `monthly_totals` suma los movimientos confirmados por mes de presupuesto, cuenta y categoría, separados en gastos, ingresos y reembolsos. Los reembolsos salen una fila por categoría repartida y una con categoría vacía para lo no repartido ("Sin asignar"). El presupuesto, las gráficas y el resumen de Inicio leen de ella.

- La vista `debt_balances` da cada deuda con lo pagado y lo pendiente; `person_balances`, el saldo de cada persona (lo que te debe, lo que le debes y cuántas deudas abiertas). `monthly_totals` deja fuera las categorías `debt_settlement`.
- `save_transaction(id, movimiento, partes, pagos, estado_desde, recordar_remitente, partes_del_ingreso)` guarda un movimiento con lo que la gente te debe de él y las deudas que paga en una sola escritura, y, si se le pide, recuerda el remitente para la persona que paga (en lugar de la que tuviera). Corre con los permisos del usuario (aplica RLS). La app la usa solo cuando el movimiento tiene o tuvo partes o pagos, y Por revisar al ligar un pago.
- `sender_other_movements(remitente, excluir)` cuenta los movimientos confirmados de un remitente que no pagan deudas; decide si "Recordar esta cuenta" viene apagado.
- `create_api_token(etiqueta)` crea un token (`stk_` + 64 caracteres hex), guarda su hash y lo devuelve en claro una sola vez. Máximo 20 activos por usuario.
- `use_api_token(hash)` (solo `service_role`) devuelve el usuario del token activo con ese hash y anota su último uso.
- `ingest_transaction(usuario, fuente, movimiento)` (solo `service_role`) guarda un movimiento automático en Por revisar o lo junta con uno que ya existía (regla en "Flujo desde Atajos de iPhone"). La usan `import-email` e `ingest-event`.

Reglas de `debts` y `debt_payments` (las valida la base de datos; las sumas, con triggers diferidos para que bajar el monto y las partes en la misma escritura funcione):

- **Te debe** con movimiento: la parte de un gasto confirmado (una por persona y gasto); lo que deben todos no pasa del gasto. Sin movimiento: una deuda anotada a mano.
- **Le debes**: nunca lleva movimiento; `expense` lleva categoría de gasto (no de sistema) y `borrowed` no lleva categoría.
- Una deuda no baja de lo ya pagado, y con pagos no cambia de persona ni de tipo.
- **Un pago** es de un movimiento confirmado: ingreso si te deben, gasto si debes. La categoría corresponde a la clase de la deuda: reembolso (parte de un gasto), Cobro de deuda (sin movimiento), una categoría de gasto normal ("Un gasto mío") o Pago de deuda ("Me prestaron dinero"). Un ingreso puede pagar las dos clases de lo que te deben (con `income_parts`); un gasto, una sola. Un movimiento no paga más que su monto.
- Un gasto con partes no cambia de tipo, no deja de estar confirmado y no baja de lo que suman sus partes; un movimiento con pagos tampoco cambia de tipo ni de estado.

Reglas de `transactions`:

- **Monto** siempre positivo en centavos (entero); el tipo decide si suma o resta.
- **Cuenta destino** solo en transferencias.
- **Estado:** confirmada, por revisar o descartada (en la base de datos: `confirmed`, `pending_review`, `discarded`). Solo las confirmadas cuentan en saldos, presupuesto y gráficas.
- **Origen** (`source`): `manual`, `gmail`, `wallet` o `notification`; la vía que lo creó.
- **Fuentes** (`sources`): todas las vías automáticas por las que llegó (`gmail`, `wallet`, `notification`), en orden de llegada. Un manual empieza vacío; si después llega el correo del mismo pago, se agrega `gmail`.
- **Cuenta:** puede quedar vacía solo en un gasto o ingreso por revisar o descartado (un pago de Wallet con tarjeta sin mapeo). Para confirmar hay que elegirla.
- **Id del correo:** el ID del mensaje de Gmail, único. Evita duplicados si el script procesa un correo dos veces.
- **Comercio** (`merchant`): el comercio o la contraparte como lo escribió el banco; sirve para sugerir la categoría.
- **Posible duplicado** (`possible_duplicate_of`): cuando un movimiento automático coincide igual de cerca con dos que ya existían, el más reciente de ellos; también el manual con la misma cuenta, monto y fecha que una transferencia importada.
- El monto puede quedar vacío solo mientras está por revisar (pago de TDC, cuyo correo no trae monto).
- **Mes de presupuesto** (`budget_month`): solo en ingresos y opcional. Vacío significa automático (se recalcula si cambia la fecha). Si tiene valor, es como mucho un mes antes o después del mes de la fecha.
- **Reparto del reembolso** (`refund_splits`): lista `[{category_id, amount_cents}]`, vacía por defecto. Solo en reembolsos con monto; cada categoría es de gasto del mismo usuario, aparece una vez y con monto positivo, y la suma no pasa del monto del reembolso. Va en la misma fila para que guardar el movimiento y su reparto sea una sola escritura. Como no tiene llave foránea, un trigger impide borrar una categoría que aparezca en algún reparto (igual que una con movimientos: se archiva). Reemplazó a `covers_category_id`; los datos se migraron como reparto del monto completo.
- **Partes del ingreso** (`income_parts`): lista `[{category_id, amount_cents, budget_month?}]`, vacía por defecto. Lo que cuenta en otra categoría de ingreso que la del movimiento: el "Cobro de deuda" de un pago mixto y el sobrante (de un pago o de un reembolso repartido). La categoría del movimiento cubre el resto y es la de reembolso si alguna parte lo es (una parte nunca es reembolso). Cada categoría aparece una vez, los montos son positivos y suman menos que el movimiento, y la parte de "Cobro de deuda" es exactamente lo que pagan las deudas sin movimiento. `monthly_totals` cuenta cada parte con las reglas de su categoría. En Movimientos, el movimiento se filtra por su categoría principal.
- **Concepto** (`concept`): el concepto de pago de un SPEI, como lo escribió el banco; sirve para sugerir la categoría.

## Flujo de importación desde Gmail

El Apps Script solo mueve correos; toda la interpretación vive en una función de Supabase dentro del repo. Así el script casi nunca cambia, y el lector de Santander se puede probar y corregir con Claude Code como cualquier otro código.

1. Santander envía el correo de la compra a Gmail.
2. Un filtro de Gmail le pone la etiqueta `santander` según el remitente.
3. Cada 10 minutos, el Apps Script busca correos con `label:santander` de los últimos 3 días (nunca antes de la fecha de inicio configurada). Gmail agrupa en un hilo los correos con el mismo asunto y las etiquetas son por hilo, así que decide mensaje por mensaje con la lista de IDs ya enviados, no por etiqueta.
4. Por cada correo, el script envía a la función `import-email` de Supabase el ID del mensaje, la fecha, el asunto y el cuerpo en texto. Se autentica con un token secreto guardado en las propiedades del script, nunca en el código.
5. La función valida el token y pasa el correo por el lector de Santander, que extrae monto, comercio, fecha, últimos 4 dígitos y si es cargo o abono.
6. Con los últimos 4 dígitos encuentra la cuenta y guarda el movimiento como `por_revisar`, con origen `gmail`. Si el ID del correo ya existe, no hace nada. Si el mismo pago ya llegó por otra vía (Wallet) o se registró a mano, no crea otro: lo junta con ese (regla en "Flujo desde Atajos de iPhone") y contesta `duplicate`.
7. Sugiere la categoría (y, en reembolsos, el reparto): la del último movimiento confirmado con el mismo comercio y el mismo concepto de pago; si no hay, con el mismo comercio. El reparto se copia igual si el monto es el mismo (un reembolso que se repite); si el anterior iba a una sola categoría, se propone el monto completo a esa; si no, queda sin repartir. En SPEI el comercio es el remitente, así que el concepto distingue depósitos distintos que vienen de la misma cuenta. Los movimientos anteriores que pagaron deudas no cuentan para esto (su categoría y reparto salían de las deudas; la app sugiere ligar el pago). El mes de presupuesto queda automático.
8. Si el lector no reconoce el correo y no es un movimiento (asunto de aviso conocido, como estado de cuenta o promoción, o texto sin ninguna terminación de cuenta o tarjeta), se registra como **ignorado**: no aparece en "Correos no reconocidos" y en Gmail queda como `procesado`. Un movimiento nuevo casi seguro trae terminación, así que sigue apareciendo como no reconocido. Detalle en `docs/importacion-gmail.md`.
9. Si todo salió bien, el script le pone la etiqueta `procesado` al hilo. Si el lector no reconoció el formato, le pone `santander-error` (gana sobre `procesado`), para verlo en Gmail; el texto recibido se ve en la app para corregir el lector. Las etiquetas son solo referencia visual.
10. En la app, la bandeja "Por revisar" muestra lo importado para confirmar, corregir o descartar, y al final "Ver correos ignorados" con su asunto y fecha.

Reglas para que no se complique después:

- **Un lector por banco**, en su propio archivo (`parsers/santander.ts`), con pruebas que usan correos reales de ejemplo con los datos sensibles tapados.
- **Nada entra directo a las finanzas:** todo pasa por "Por revisar".
- **Sin duplicados:** el ID del correo es único en la base de datos, y el mismo pago que llega por correo y por Wallet queda como uno solo.
- **Los errores se ven:** un correo no reconocido queda marcado en Gmail, no se pierde.
- **El código del Apps Script también vive en el repo** (`apps-script/`), aunque se pegue a mano en Google.
- **Instalación paso a paso:** `docs/importacion-gmail.md`.

## Flujo desde Atajos de iPhone

1. Al pagar con Apple Pay, la automatización "Transacción" de Atajos corre en el iPhone y manda un `POST` a `ingest-event` con el header `Authorization: Bearer <token>` (pasos en `docs/atajos.md`).
2. La función busca el sha256 del token en `api_tokens` (`use_api_token`). Sin token, inválido o revocado: `401` sin más detalle. Nunca registra en los logs el token ni el JSON.
3. Valida y normaliza el JSON. El monto pasa a centavos; acepta número o texto como lo escribe el iPhone (`$1,234.56`, `1234.56`, `MX$1,234.56`, `1.234,56`, `12,50`). La fecha es la de Ciudad de México de `occurred_at`, o de la hora de llegada si no viene.
4. Cada fuente tiene su lector en `supabase/functions/ingest-event/sources/`. **Wallet:** un gasto; la tarjeta se busca en `wallet_cards` y, sin mapeo (o con la cuenta archivada), llega sin cuenta. **Notificación:** sin lector todavía; el evento se guarda como error con su texto, para tener los ejemplos con qué escribirlo.
5. Sugiere la categoría igual que el correo (mismo comercio) y guarda con `ingest_transaction`.
6. Registra el evento en `ingest_events` con su resultado: `created`, `duplicate` o `error`.

JSON que recibe:

```json
{
  "source": "wallet",
  "occurred_at": "2027-01-10T11:30:00-06:00",
  "amount": "$89.90",
  "merchant": "CAFETERIA EJEMPLO",
  "card": "Tarjeta de Prueba",
  "text": null
}
```

| Campo | Obligatorio | Notas |
| --- | --- | --- |
| `source` | Sí | `wallet` o `notification` |
| `occurred_at` | No | ISO 8601 con zona; no más de un día en el futuro |
| `amount` | En `wallet` | Número (pesos) o texto; positivo |
| `merchant` | No | Comercio; también es la descripción (o "Pago con Wallet") |
| `card` | No | Nombre de la tarjeta en Wallet, para el mapeo a cuenta |
| `text` | No | Texto de la notificación (hasta 2,000 caracteres) |

Respuestas: `200 {status: "created" | "duplicate", transactionId}`, `400 {error: "bad_request", detail}`, `401`, `405`, `413` (más de 16 KB), `422 {error: "unsupported_source"}` y `500`.

**Regla de deduplicación** (`ingest_transaction`, la misma para correo y Atajos; pruebas en `supabase/tests/database/ingest_dedupe.test.sql`):

- Solo aplica a gastos e ingresos con monto. Transferencias y pagos de TDC sin monto se crean como siempre.
- **Candidatos:** movimientos que no estén descartados, de la misma dirección (gasto o ingreso), el mismo monto, con fecha a ±2 días y de la misma cuenta; si alguno de los dos no tiene cuenta, la cuenta no se compara. Pueden estar por revisar o confirmados, y ser manuales.
- **Un candidato no puede haber llegado ya por la misma fuente**: una fuente nunca reporta dos veces el mismo pago (el correo tiene su ID; Wallet corre una vez por pago). Así, dos pagos iguales en días seguidos siguen siendo dos.
- **Un solo candidato más cercano en fecha:** no se crea otro. Se agrega la fuente a `sources`, se llena la cuenta y el comercio si faltaban y, si llegó por correo, se guarda el ID del mensaje en ese movimiento (para que reenviar el correo siga siendo duplicado). Un movimiento confirmado sigue confirmado.
- **Empate en la distancia más corta:** se crea en Por revisar con "Posible duplicado" del más reciente de los empatados, en lugar de juntarlo a ciegas.
- **Sin candidatos:** se crea en Por revisar.
- Un candado por usuario evita que dos peticiones al mismo tiempo creen dos movimientos.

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

La app tiene cuatro pestañas abajo (Inicio, Movimientos, Presupuesto y Más) y un botón "+" junto a la barra para registrar, pensada para usarse con una mano en el iPhone. El diseño está en `docs/diseno.md`.

| Pantalla | Qué muestra | Acciones |
| --- | --- | --- |
| Inicio | "Te quedan" del mes con por día y barra de progreso, tarjeta de "Por revisar" (si hay), cuentas, 3 movimientos recientes | "+" para registrar; tocar una cuenta abre su detalle |
| Detalle de cuenta | Saldo; en crédito, "Al corte" y "Periodo actual"; movimientos de la cuenta por día | Editar y borrar movimientos |
| Movimientos | Lista por día; selector de mes bajo el título; hoja de filtros con cuentas y categorías (varias a la vez) y tipo (Todos, Gastos, Ingresos, Reembolsos, Transferencias), con los filtros activos como chips | Editar; deslizar para borrar con deshacer; seleccionar varios para cambiar categoría o borrar |
| Presupuesto | Selector de mes (del movimiento más antiguo al mes actual) y segmentado Resumen / Gráficas. Resumen: Puedes gastar, gastos fijos, lo que llevas (Gastaste − Te reembolsaron = Te costó), te quedan o te pasaste, barra apilada, en qué se fue, ahorro del mes contra meta, límites y la línea del ahorro del año; un mes pasado es de solo lectura y muestra cómo terminó. Gráficas: por categoría del mes (Te costó, Gastaste o Reembolsos), tendencia de 6 meses y ahorro del año contra la meta | Editar fuentes de ingreso, % de ahorro, gastos fijos y límites; tocar un segmento de la barra; cambiar mes; en Gráficas, cuentas (varias a la vez) y modo |
| Por revisar | Movimientos importados (de Gmail o de los Atajos) con la vía por la que llegaron ("Correo", "Wallet", "Notificación"); se abre desde la tarjeta de Inicio o desde Más. Si uno parece el pago de una deuda, "¿Es el pago de {nombre}? · $X de $Y pendientes" | Confirmar, cambiar categoría, elegir la cuenta si llegó sin ella, descartar (también deslizando); Confirmar todos; "Sí, ligar", "Ajustar reparto" o "No"; "Es un pago de una persona" en los ingresos |
| Más | Lista agrupada: Por revisar y Correos de Gmail con contador, Cuentas, Categorías, Presupuesto del mes, Notificaciones, Atajos de iPhone, Personas (con "Te deben $X" y "Le debes $Y"), un espacio para funciones futuras y la sesión | Cerrar sesión |
| Personas | "En total": te deben y le debes; las personas activas con su saldo; las archivadas aparte | Nueva persona; tocar una abre su detalle |
| Detalle de persona | Saldo grande; "Te debe" y "Le debes" con cada deuda abierta, lo pendiente y "Pagado $X de $Y" con barra; "Saldadas" plegada | Anotar deuda, Le presté, Te pagó, Le pagaste; tocar una deuda muestra sus pagos y el gasto original; editar o borrar las anotadas a mano; Editar persona (nombre, remitentes recordados, archivar) |
| Correos de Gmail | Correos no reconocidos (con su contador) y los últimos ignorados | Marcar como resuelto |
| Atajos de iPhone | Tokens activos (creado y último uso), tarjetas de Wallet con su cuenta (y las que llegaron sin cuenta) y la dirección del atajo | Crear token (se muestra una vez, con Copiar), revocar (mantener presionado), agregar, cambiar o quitar una tarjeta, copiar la dirección |
| Notificaciones | Si el dispositivo no puede recibirlas, por qué (agregar a la pantalla de inicio, iOS viejo, bloqueadas); si no, un interruptor por aviso y "Ocultar montos" | Activar notificaciones, enviar notificación de prueba, desactivar en este dispositivo |

El registro rápido es una hoja que sube desde abajo, no una pantalla aparte; se cierra arrastrándola hacia abajo. Inicio, Movimientos, Presupuesto y Más se recargan al jalar hacia abajo desde arriba. Al final de cualquier pantalla, el contenido rebota con la misma elasticidad, sin recargar.

## Fases de desarrollo

Son cinco fases en orden, más la Fase 6 (notificaciones), la Fase 7 (cuentas con personas), la Fase 8 (pulido de interfaz) y la Fase 9 (Atajos de iPhone), que se agregaron después. Excepción: la Fase 3 se hizo antes que la Fase 2, para dejar de capturar a mano las compras con tarjeta lo antes posible. Cada una termina con algo que ya se puede usar en el iPhone, y no se empieza la siguiente hasta cumplir su criterio de "listo".

1. **Fase 0: Base.** Repo en GitHub, proyecto Vite + React + TypeScript, Supabase conectado, login con correo, despliegue en Vercel y manifest PWA.
   - Listo cuando: la app abre desde el ícono en la pantalla de inicio del iPhone, en pantalla completa, y se puede iniciar sesión.
2. **Fase 1: Cuentas y movimientos.** Tablas y reglas de seguridad, categorías por defecto, CRUD de cuentas, registro rápido, lista de movimientos y saldos.
   - Listo cuando: se usa una semana registrando todo a mano y los saldos cuadran con el banco.
3. **Fase 2: Presupuesto y gráficas.** Presupuesto total por mes (ingresos planeados − ahorro), configuración por mes con copia al mes siguiente, límites opcionales por categoría, avisos al 80 % y 100 %, vista del año, gráficas y resumen en Inicio.
   - Listo cuando: al final del mes se puede ver en qué se gastó, si se respetó el presupuesto y si se cumplió la meta de ahorro.
4. **Fase 3: Importación desde Gmail.** Lector de Santander con pruebas, función `import-email`, Apps Script, filtro de Gmail y bandeja "Por revisar".
   - Listo cuando: una compra con tarjeta aparece en "Por revisar" en menos de 15 minutos, sin duplicados.
5. **Fase 4: Pulido.** Modo oscuro, funcionamiento sin conexión para registrar y sincronizar después, exportar a CSV.
   - Listo cuando: lo que se decida al terminar la fase 3.

6. **Fase 6: Notificaciones push.** Web Push con VAPID, service worker propio, suscripciones y preferencias, avisos de importación y automáticos con pg_cron, y la pantalla Notificaciones (plan en `docs/fase6-plan.md`).
   - Listo cuando: la notificación de prueba y la de una compra importada llegan al iPhone y abren la pantalla correcta.
7. **Fase 7: Cuentas con personas.** Personas con su saldo, partes de un gasto que te deben, préstamos, deudas anotadas a mano en los dos sentidos, pagos parciales y la sugerencia "¿Es el pago de…?" en Por revisar (plan en `docs/fase7-plan.md`).
   - Listo cuando: una cena dividida, el SPEI con que te pagan tu parte ligado con un toque y una deuda tuya pagada dejan el presupuesto como dicen las reglas de cálculo.
8. **Fase 8: Pulido de interfaz.** Inicio sin la tarjeta del anillo y con el encabezado "Cuentas", un control segmentado estilo iOS 26 para todos los selectores y compartir con una persona el resumen de lo que te debe (plan en `docs/fase8-plan.md`).
   - Listo cuando: los selectores se usan con toque, scrub y teclado, y el resumen llega a WhatsApp desde el iPhone.
9. **Fase 9: Atajos de iPhone.** Función `ingest-event`, tokens personales, mapeo de tarjetas de Wallet, registro de eventos y deduplicación entre fuentes, también para los correos (plan en `docs/fuentes-plan.md`). La fuente de notificaciones de Santander queda para cuando haya ejemplos.
   - Listo cuando: un pago con Apple Pay aparece en Por revisar en segundos y, al llegar su correo, sigue siendo un solo movimiento que dice "Wallet · Correo".

Nota: el rediseño de interfaz (Fase 4, `docs/diseno.md`, con el modo oscuro) y la interacción y pulido visual (Fase 5, `docs/fase5-plan.md`) se hicieron antes del pulido técnico. Funcionar sin conexión y exportar a CSV siguen pendientes.

## Fuera de alcance

Esto no entra en el MVP, para que el proyecto se pueda terminar:

- Otros bancos distintos de Santander.
- Varias monedas.
- Compartir la app con otras personas. Las Personas de la Fase 7 son solo nombres para llevar cuentas: no tienen cuenta ni ven nada.
- App nativa en el App Store.
- Leer fotos de tickets o importar estados de cuenta en PDF.
- Inversiones, metas de ahorro por objetivo (viaje, fondo de emergencia, etc.) y meses sin intereses. El porcentaje de ahorro mensual del presupuesto sí entra.

## Preguntas abiertas

- [ ] El 5 de enero, al pagar la TDC, revisar si llega un correo de cargo en débito con el monto. Si llega, se agrega al lector y el pago se importa completo.
- [ ] Ejemplo de retiro en cajero, cuando haya uno.
- [ ] Ejemplos de notificaciones de la app de Santander (quedan en `ingest_events` al mandarlas con `source: "notification"`), para escribir su lector.
