# Segunda vía de entrada: Atajos de iPhone (plan)

## Contexto

Hoy los movimientos automáticos llegan solo por correo: el Apps Script manda cada correo de Santander a `import-email`, que lo lee, lo guarda en "Por revisar" y evita repetir un correo por su ID de Gmail. Esta etapa suma una segunda vía sin tocar esa: automatizaciones de Atajos en el iPhone que mandan un JSON a una función nueva, `ingest-event`. La primera fuente es **Wallet** (la automatización "Transacción", que corre al pagar con Apple Pay). La fuente **Notificación** (avisos de la app de Santander) queda preparada pero sin lector hasta tener ejemplos reales.

Como el mismo pago puede llegar por Wallet y por correo, lo central es **no duplicar**: una sola regla, en una función SQL, que usan las dos vías.

Mismo método que las fases anteriores: un commit por etapa que marca su casilla; las etapas se hacen de corrido y al final, con `npm test` y `npm run build` en verde, push a `main`.

## Etapas

- [x] **1. Plan.** Este documento.
- [x] **2. Base de datos.** Migración `ingest_sources`: tokens, mapeo de tarjetas de Wallet, eventos, cambios a `transactions` y la función de deduplicación `ingest_transaction`. Pruebas pgTAP. `db push --dry-run`, `db push`, tipos regenerados y pgTAP corrido contra el proyecto (con rollback forzado).
- [x] **3. import-email usa la regla nueva.** El insert pasa por `ingest_transaction`. La sugerencia de categoría y el normalizado de texto pasan a `_shared` para que los use también `ingest-event`. La dedupe por ID de Gmail no cambia.
- [x] **4. Función `ingest-event`.** Token Bearer, validación y normalizado del JSON, fuente Wallet, fuente Notificación como pendiente, registro de cada evento. Pruebas Vitest. Despliegue con `--no-verify-jwt`.
- [x] **5. App.** Más → Ajustes → "Atajos de iPhone" (tokens y tarjetas de Wallet) y Por revisar (de dónde vino cada movimiento y elegir cuenta cuando no se conoce).
- [x] **6. Documentación y cierre.** `docs/proyecto.md` (flujo, JSON y regla de deduplicación) y `docs/atajos.md` (cómo armar la automatización). `npm test`, `npm run build`, revisión de datos personales y push.

## Base de datos

### `api_tokens`

`id, user_id, label, token_hash, created_at, last_used_at, revoked_at`.

- El token se genera **en la base de datos** con `create_api_token(label)` (RPC, `security definer`, solo `authenticated`): `stk_` + 64 caracteres hex de `gen_random_bytes(32)`. Guarda solo `sha256` en hex y devuelve el token en claro una sola vez. Así la entropía y el formato del hash no dependen del cliente.
- RLS: cada usuario ve los suyos. La app no puede leer `token_hash` (permiso de `select` por columnas), solo puede cambiar `revoked_at` (permiso de `update` por columna) y no puede insertar directo. Revocar es definitivo: un trigger impide quitar `revoked_at` una vez puesto.
- Etiqueta de 1 a 60 caracteres; como mucho 20 tokens activos por usuario.

### `wallet_cards`

`id, user_id, card_name, account_id, created_at`. "Tarjeta en Wallet" (el nombre que manda el atajo) → cuenta de la app. Único por usuario sin importar mayúsculas ni espacios de más (`card_key` generado). La cuenta es del mismo usuario (llave foránea compuesta). RLS completo para el dueño.

### `ingest_events`

`id, user_id, token_id, source, received_at, occurred_at, amount_cents, merchant, card, text, status, error, transaction_id, raw`. Una fila por cada petición autenticada a `ingest-event`. `status`: `created`, `duplicate` o `error`. `raw` (el JSON recibido, recortado) solo se guarda si hubo error, para corregir el atajo o el lector, igual que el cuerpo de los correos fallidos. La app lo lee y lo borra; solo `service_role` escribe.

### `transactions`

- `source` acepta además `wallet` y `notification` (el origen que lo creó).
- Columna nueva `sources text[]`: todas las fuentes automáticas por las que llegó (`gmail`, `wallet`, `notification`). Los importados de antes quedan con `{gmail}`; los manuales con `{}`.
- `account_id` puede quedar vacío **solo** en un gasto o ingreso por revisar o descartado (Wallet sin mapeo). Confirmar exige cuenta.

### Regla de deduplicación: `ingest_transaction(user, source, tx)`

Una sola función SQL (`security invoker`, solo `service_role`) que usan `import-email` e `ingest-event`. Toma un candidato de movimiento (tipo, monto, fecha, cuenta, descripción, comercio, categoría sugerida…) y decide, con un candado por usuario para que dos peticiones simultáneas no creen dos:

1. Solo aplica a gastos e ingresos con monto. Transferencias y pagos de TDC sin monto se crean como hoy.
2. **Candidatos:** movimientos del usuario que no estén descartados, del mismo tipo (gasto o ingreso), mismo monto, fecha a ±2 días y misma cuenta; si alguno de los dos no tiene cuenta, la cuenta no se compara.
3. **Un candidato no puede haber llegado ya por la misma fuente.** Una fuente nunca reporta dos veces el mismo pago (Gmail tiene su propio ID; Wallet corre una vez por pago), así que si ya trae `wallet`, otro evento de Wallet es otra compra. Sin esto, dos cafés iguales en días seguidos se fusionarían.
4. **Uno solo, o uno más cercano en fecha:** no se crea nada. Se agrega la fuente a `sources`, se llena la cuenta si faltaba y, si llegó por correo, se guarda el ID del mensaje en ese movimiento. Resultado `duplicate`.
5. **Empate en la distancia más corta:** se crea en Por revisar con `possible_duplicate_of` apuntando al más reciente de los empatados, para que la tarjeta muestre "Posible duplicado". Resultado `created`.
6. **Sin candidatos:** se crea en Por revisar. Resultado `created`.

Los manuales también son candidatos (llegan con `sources = {}`): si registraste a mano y luego llega el correo o Wallet, no se duplica. Antes, un correo con la misma cuenta, monto y fecha que un manual se creaba con advertencia; ahora se fusiona. La advertencia vieja se queda para los casos que la regla nueva no cubre (transferencias).

Pruebas pgTAP (`supabase/tests/database/ingest_dedupe.test.sql`): mismo monto y fecha → duplicado; correo después de Wallet → duplicado (y guarda la cuenta y el ID del correo); montos distintos → nuevo; fuera de ±2 días → nuevo; dos candidatos empatados → nuevo con advertencia; el más cercano gana; misma fuente no fusiona; descartado no cuenta; otra dirección no cuenta; Wallet sin cuenta se fusiona con correo con cuenta; permisos y RLS de las tablas nuevas.

## import-email

Solo cambia el paso de guardar: en lugar del `insert`, llama a `ingest_transaction(user, 'gmail', draft + sugerencia + messageId)`. Si el resultado es `duplicate`, contesta `duplicate` (el Apps Script ya lo toma como correcto), registra el correo como importado ligado a ese movimiento y no manda aviso push. Lo demás (ID de Gmail, ignorados, no reconocidos, avisos) queda igual.

## ingest-event

- `POST` con `Authorization: Bearer <token>`. Token ausente, inválido o revocado → `401 {"error":"unauthorized"}` sin más detalle. Se busca por el hash; al usarlo se actualiza `last_used_at`. Nunca se registra en consola el token ni el JSON.
- JSON: `{ source: "wallet" | "notification", occurred_at?, amount, merchant?, card?, text? }`, a lo más 16 KB.
- Monto: número o texto. Acepta `$1,234.56`, `1234.56`, `MX$1,234.56`, `1,234.56 MXN`, `1.234,56`, `12,50`. Siempre positivo; a centavos sin flotantes.
- `occurred_at`: ISO 8601 (lo que da "Fecha actual" con formato ISO en Atajos); sin él, la hora de llegada. La fecha del movimiento es la de Ciudad de México.
- **Wallet:** gasto. `card` se busca en `wallet_cards`; sin mapeo, llega sin cuenta. Descripción y comercio = `merchant` (o "Pago con Wallet"). Sugiere categoría igual que el correo.
- **Notificación:** aún sin lector. Se guarda el evento como `error` ("Sin lector todavía") con el texto, para tener ejemplos reales con qué escribirlo. Agregarla después es escribir `sources/notification.ts` (texto → borrador) con sus pruebas.
- Respuestas: `200 {status:"created"|"duplicate", transactionId}`, `400 {error:"bad_request", detail}`, `401`, `405`, `422 {error:"unsupported_source"}`, `500`. Las peticiones autenticadas con error también quedan en `ingest_events`.
- Aviso push como el de los correos cuando se crea un movimiento (no si es duplicado). Se agregó después del plan.

## App

- **Más → Ajustes → Atajos de iPhone** (`/mas/atajos`, ruta hija de `TabLayout`):
  - "Tokens": cada token activo con su etiqueta, creado y último uso. Tocar uno abre una hoja con "Revocar token" (`HoldButton`). "Crear token" abre una hoja con la etiqueta; al crearlo muestra el token una sola vez con "Copiar" y el aviso "No se vuelve a mostrar".
  - "Tarjetas en Wallet": cada mapeo "nombre → cuenta". "Agregar tarjeta" y tocar uno abren una hoja con el nombre (con sugerencias de los nombres que ya llegaron sin mapeo) y la cuenta; borrar con `HoldButton`.
  - Pie con la URL del endpoint para copiarla en el atajo.
- **Por revisar:** cada tarjeta dice por dónde llegó ("Correo", "Wallet", "Notificación", unidas con " · "). Si no tiene cuenta, la tarjeta muestra la fila "Cuenta" para elegirla y no se puede confirmar sin ella (tampoco con "Confirmar todos"). El título de la sección pasa de "Importados de Gmail" a "Importados".

## Fuera de alcance

- El lector de notificaciones de Santander.
- Pantalla para ver `ingest_events` (por ahora se consulta en Supabase).
- Reasignar solos los pendientes sin cuenta al agregar un mapeo.

## Después del plan

- Por revisar aprende la tarjeta al confirmar con cuenta (el nombre sale de `ingest_events`), y los nombres se comparan con `_shared/walletCard.ts`.
